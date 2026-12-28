import { JSDOM } from "jsdom";
import { parseRssFeed } from "feedsmith";
import { describe, expect, it } from "vite-plus/test";
import generated from "../.generated/manifest.json";
import generatedOg from "../.generated/og.json";
import { dashboardDescription, dashboardPreviews, dashboardSummary } from "../src/catalog.ts";
import { dashboardPath } from "../src/i18n.ts";
import {
  dashboardOgImagePath,
  OG_CONTENT_TYPE,
  OG_HEIGHT,
  OG_WIDTH,
  type OgImageSizes,
} from "../src/og.ts";
import { RSS_PATH, siteURL, type Manifest } from "../src/registry.ts";
import { buildRssFeed, RSS_DESCRIPTION, rssDashboards } from "../src/rss.ts";

const manifest: Manifest = generated;
const ogSizes: OgImageSizes = generatedOg;

describe("RSS feed generation", () => {
  it("builds a valid, deterministic RSS 2.0 feed for new dashboards", () => {
    const xml = buildRssFeed(manifest, ogSizes);
    expect(xml).toBe(buildRssFeed(manifest, ogSizes));
    expect(xml.startsWith("<?xml ")).toBe(true);

    const feed = parseRssFeed(xml);
    expect(feed.title).toBe(manifest.registry.name);
    expect(feed.link).toBe(siteURL(manifest, "/"));
    expect(feed.description).toBe(RSS_DESCRIPTION);
    expect(feed.language).toBe("en");
    expect(feed.atom?.links).toContainEqual({
      href: siteURL(manifest, RSS_PATH),
      rel: "self",
      type: "application/rss+xml",
    });

    const ordered = rssDashboards(manifest);
    expect(feed.items).toHaveLength(ordered.length);
    expect(feed.items?.map((item) => item.link)).toEqual(
      ordered.map(({ id }) => siteURL(manifest, dashboardPath(id))),
    );
    expect(feed.items?.map((item) => item.guid)).toEqual(
      ordered.map(({ id }) => ({ value: siteURL(manifest, dashboardPath(id)), isPermaLink: true })),
    );

    const newestDate = manifest.dashboardPublishedAt[ordered[0]!.id];
    expect(newestDate).toBeDefined();
    expect(Date.parse(feed.lastBuildDate!)).toBe(Date.parse(newestDate!));

    for (const [index, dashboard] of ordered.entries()) {
      const item = feed.items![index]!;
      const publishedAt = manifest.dashboardPublishedAt[dashboard.id];
      expect(publishedAt, `Missing published timestamp for ${dashboard.id}`).toBeDefined();
      expect(Date.parse(item.pubDate!)).toBe(Date.parse(publishedAt!));
      expect(item.authors).toBeUndefined();
      if (dashboard.author) {
        expect(item.dc?.creators).toEqual([dashboard.author]);
      } else {
        expect(item.dc?.creators).toBeUndefined();
      }
      if (dashboard.category) {
        expect(item.categories).toEqual([{ name: dashboard.category }]);
      }
      const ogPath = dashboardOgImagePath(dashboard.id);
      const ogURL = siteURL(manifest, ogPath);
      const ogSize = ogSizes[ogPath];
      expect(ogSize, `Missing OG image size for ${dashboard.id}`).toBeGreaterThan(0);
      expect(item.enclosures).toEqual([
        {
          url: ogURL,
          length: ogSize,
          type: OG_CONTENT_TYPE,
        },
      ]);
      expect(item.media?.contents).toEqual([
        {
          url: ogURL,
          fileSize: ogSize,
          type: OG_CONTENT_TYPE,
          medium: "image",
          width: OG_WIDTH,
          height: OG_HEIGHT,
        },
      ]);
      const preview = dashboardPreviews(dashboard, manifest)[0];
      if (preview) {
        expect(item.content?.encoded).toContain(siteURL(manifest, preview.path));
      } else {
        expect(item.content?.encoded).not.toContain("<img ");
      }
      const editorial = dashboardDescription(dashboard, manifest, "en");
      expect(item.description).toBe(
        dashboardSummary(dashboard, manifest, "en") ??
          `${dashboard.name} — a community dashboard for Metrix.Bar.`,
      );
      if (editorial) {
        const renderedText = JSDOM.fragment(item.content!.encoded!).textContent;
        expect(renderedText).toContain(editorial.overview);
        expect(renderedText).toContain(editorial.requirements);
      }
      expect(item.content?.encoded).toContain(siteURL(manifest, dashboardPath(dashboard.id)));
    }
  });

  it("orders by publish date descending, preserves catalog tie order, and degrades cleanly without dates", () => {
    const base = manifest.registry.dashboards[0]!;
    const custom: Manifest = {
      ...structuredClone(manifest),
      registry: {
        ...manifest.registry,
        dashboards: [
          { ...base, id: "tied-high-stars", name: "Duplicate" },
          { ...base, id: "undated", name: "Undated" },
          { ...base, id: "tied-low-stars", name: "Duplicate" },
          { ...base, id: "newest", name: "Newest" },
        ],
      },
      dashboardPublishedAt: {
        "tied-high-stars": "2026-11-29T10:00:00.000Z",
        "tied-low-stars": "2026-11-29T10:00:00.000Z",
        newest: "2026-11-30T12:00:00.000Z",
      },
    };
    const feed = parseRssFeed(buildRssFeed(custom));
    expect(feed.items?.map((item) => item.title)).toEqual([
      "Newest",
      "Duplicate (tied-high-stars)",
      "Duplicate (tied-low-stars)",
      "Undated",
    ]);
    expect(Date.parse(feed.lastBuildDate!)).toBe(Date.parse("2026-11-30T12:00:00.000Z"));
    expect(feed.items?.at(-1)?.pubDate).toBeUndefined();

    custom.dashboardPublishedAt = {};
    const undated = parseRssFeed(buildRssFeed(custom));
    expect(undated.lastBuildDate).toBeUndefined();
    expect(undated.items?.every((item) => item.pubDate === undefined)).toBe(true);
    expect(undated.items?.map((item) => item.link)).toEqual(
      custom.registry.dashboards.map(({ id }) => siteURL(custom, dashboardPath(id))),
    );
    expect(undated.items?.every((item) => item.enclosures === undefined)).toBe(true);
    expect(undated.items?.[0]?.media?.contents).toEqual([
      {
        url: siteURL(custom, dashboardOgImagePath("tied-high-stars")),
        type: OG_CONTENT_TYPE,
        medium: "image",
        width: OG_WIDTH,
        height: OG_HEIGHT,
      },
    ]);
  });

  it("escapes untrusted metadata and rejects unsafe homepage schemes in HTML content", () => {
    const custom = structuredClone(manifest);
    const dashboard = {
      ...custom.registry.dashboards[0]!,
      id: "untrusted",
      name: '<script>alert("name")</script>',
      author: '<img src=x onerror="alert(1)">',
      description: "<strong>Summary & notes</strong>",
      docs: '<script>alert("docs")</script>\n\nSecond paragraph',
      homepage: "javascript:alert(1)",
    };
    custom.registry.dashboards = [dashboard];
    custom.dashboardPublishedAt = {};

    const feed = parseRssFeed(buildRssFeed(custom));
    const item = feed.items![0]!;
    expect(item.title).toBe(dashboard.name);
    expect(item.description).toBe(dashboard.description);
    const html = item.content!.encoded!;
    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&lt;script&gt;");
    const dom = JSDOM.fragment(html);
    expect(dom.querySelectorAll("script")).toHaveLength(0);
    expect(
      Array.from(dom.querySelectorAll("a")).filter((el) => el.textContent === "Homepage"),
    ).toHaveLength(0);
    expect(Array.from(dom.querySelectorAll("p"), (p) => p.textContent).join("")).toContain(
      "Second paragraph",
    );
  });
});
