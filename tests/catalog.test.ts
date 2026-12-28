import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vite-plus/test";
import generated from "../.generated/manifest.json";
import { catalogCategories, sortedDashboards } from "../src/catalog.ts";
import {
  buildCatalogSearch,
  orderCatalogItems,
  parseCatalogParams,
  type CatalogItemMeta,
} from "../src/catalog-controls.ts";
import type { Manifest } from "../src/registry.ts";
import { homeHead } from "../src/seo.ts";
import { Home } from "../src/views/home.tsx";

function catalog(): Manifest {
  const entries: [string, string, number | null][] = [
    ["unknown", "owner/unknown", null],
    ["zero", "owner/zero", 0],
    ["fraction-a-en", "owner/lower", 7],
    ["fraction-a", "owner/lower", 7],
    ["fraction-z-third", "owner/higher", 11],
    ["fraction-z-en", "owner/higher", 11],
    ["fraction-z", "owner/higher", 11],
    ["z-tie", "owner/single", 5],
    ["codex-resets-en", "owner/languages", 10],
    ["codex-resets", "owner/languages", 10],
  ];
  return {
    ...generated,
    registry: {
      ...generated.registry,
      dashboards: entries.map(([id]) => ({ ...generated.registry.dashboards[0]!, id, name: id })),
    },
    dashboardRepositories: Object.fromEntries(entries.map(([id, repository]) => [id, repository])),
    projectStars: Object.fromEntries(entries.map(([, repository, stars]) => [repository, stars])),
  };
}

const expected = [
  "codex-resets",
  "codex-resets-en",
  "z-tie",
  "fraction-z",
  "fraction-z-en",
  "fraction-z-third",
  "fraction-a",
  "fraction-a-en",
  "zero",
  "unknown",
];

describe("catalog ranking", () => {
  it("shares project stars across distinct dashboards, preserves fractions, and breaks ties by ID", () => {
    const manifest = catalog();
    const original = manifest.registry.dashboards.map(({ id }) => id);
    expect(sortedDashboards(manifest).map(({ id }) => id)).toEqual(expected);
    expect(manifest.registry.dashboards.map(({ id }) => id)).toEqual(original);
    manifest.registry.dashboards.reverse();
    expect(sortedDashboards(manifest).map(({ id }) => id)).toEqual(expected);
  });

  it("uses the same order for static cards and JSON-LD positions", () => {
    const manifest = catalog();
    const page = JSDOM.fragment(renderToStaticMarkup(createElement(Home, { manifest })));
    expect(
      Array.from(page.querySelectorAll(".dashboard-card h3 a")).map((node) =>
        node.getAttribute("href"),
      ),
    ).toEqual(expected.map((id) => `/dashboards/${id}`));
    const data = JSON.parse(homeHead(manifest).script![0]!.innerHTML!);
    expect(data["@graph"][1].mainEntity.itemListElement).toEqual(
      expected.map((id, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: id,
        url: `https://awesome.metrix.bar/dashboards/${id}`,
      })),
    );
    expect(page.querySelectorAll("script")).toHaveLength(0);
  });

  it("groups categories by count descending, alphabet, and places other last", () => {
    const base = generated.registry.dashboards[0]!;
    const dashboards = [
      { ...base, id: "a", category: "other" },
      { ...base, id: "b", category: undefined },
      { ...base, id: "c", category: "utilities" },
      { ...base, id: "d", category: "ai" },
      { ...base, id: "e", category: "ai" },
      { ...base, id: "f", category: "analytics" },
      { ...base, id: "g", category: "analytics" },
    ];
    expect(catalogCategories(dashboards)).toEqual([
      { value: "ai", count: 2 },
      { value: "analytics", count: 2 },
      { value: "utilities", count: 1 },
      { value: "other", count: 2 },
    ]);
  });

  it("filters by category and sorts by weighted, raw stars descending, or raw stars ascending with unknown last", () => {
    const items: CatalogItemMeta[] = [
      { id: "shared-a", category: "ai", stars: 19, defaultOrder: 1 },
      { id: "shared-b", category: "monitoring", stars: 19, defaultOrder: 2 },
      { id: "top", category: "finance", stars: 127, defaultOrder: 0 },
      { id: "zero", category: "ai", stars: 0, defaultOrder: 4 },
      { id: "unknown", category: "ai", stars: null, defaultOrder: 5 },
      { id: "solo", category: "ai", stars: 5, defaultOrder: 3 },
    ];
    expect(orderCatalogItems(items, "all", "weighted").ordered.map(({ id }) => id)).toEqual([
      "top",
      "shared-a",
      "shared-b",
      "solo",
      "zero",
      "unknown",
    ]);
    expect(orderCatalogItems(items, "all", "stars-desc").ordered.map(({ id }) => id)).toEqual([
      "top",
      "shared-a",
      "shared-b",
      "solo",
      "zero",
      "unknown",
    ]);
    expect(orderCatalogItems(items, "all", "stars-asc").ordered.map(({ id }) => id)).toEqual([
      "zero",
      "solo",
      "shared-a",
      "shared-b",
      "top",
      "unknown",
    ]);
    const aiOnly = orderCatalogItems(items, "ai", "stars-asc");
    expect([...aiOnly.visibleIds]).toEqual(["zero", "solo", "shared-a", "unknown"]);
    expect(aiOnly.categoryCounts.get("all")).toBe(6);
    expect(aiOnly.categoryCounts.get("ai")).toBe(4);

    const relevance = new Map([
      ["solo", 0],
      ["top", 1],
      ["zero", 2],
    ]);
    const ranked = orderCatalogItems(items, "all", "relevance", relevance);
    expect(ranked.ordered.slice(0, 3).map(({ id }) => id)).toEqual(["solo", "top", "zero"]);
    expect([...ranked.visibleIds]).toEqual(["solo", "top", "zero"]);
    expect(ranked.categoryCounts.get("all")).toBe(3);
    expect(ranked.categoryCounts.get("ai")).toBe(2);
    expect(ranked.categoryCounts.get("finance")).toBe(1);
    expect(ranked.categoryCounts.get("monitoring")).toBeUndefined();
  });

  it("parses and serializes URL query parameters cleanly", () => {
    const valid = new Set(["all", "ai", "finance"]);
    expect(parseCatalogParams("", valid)).toEqual({
      query: "",
      category: "all",
      sort: "weighted",
    });
    expect(parseCatalogParams("?category=ai&sort=stars-asc", valid)).toEqual({
      query: "",
      category: "ai",
      sort: "stars-asc",
    });
    expect(parseCatalogParams("?q=pulse", valid)).toEqual({
      query: "pulse",
      category: "all",
      sort: "relevance",
    });
    expect(parseCatalogParams("?q=pulse&sort=stars-desc", valid)).toEqual({
      query: "pulse",
      category: "all",
      sort: "stars-desc",
    });
    expect(parseCatalogParams("?category=missing&sort=bad", valid)).toEqual({
      query: "",
      category: "all",
      sort: "weighted",
    });
    expect(parseCatalogParams("?sort=relevance", valid)).toEqual({
      query: "",
      category: "all",
      sort: "weighted",
    });
    expect(buildCatalogSearch("?ref=nav", "", "ai", "stars-desc")).toBe(
      "?ref=nav&category=ai&sort=stars-desc",
    );
    expect(buildCatalogSearch("?ref=nav", "pulse", "all", "relevance")).toBe("?ref=nav&q=pulse");
    expect(buildCatalogSearch("?ref=nav", "pulse", "finance", "stars-desc")).toBe(
      "?ref=nav&q=pulse&category=finance&sort=stars-desc",
    );
    expect(
      buildCatalogSearch("?ref=nav&q=pulse&category=ai&sort=stars-desc", "", "all", "weighted"),
    ).toBe("?ref=nav");
    expect(buildCatalogSearch("?q=pulse&category=ai", "", "all", "weighted")).toBe("");
  });
});
