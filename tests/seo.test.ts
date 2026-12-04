import { describe, expect, it } from "vite-plus/test";
import { dashboardPreviews, sortedDashboards } from "../src/catalog.ts";
import manifest from "../.generated/manifest.json";
import { dashboardPath, locales, localePath } from "../src/i18n.ts";
import {
  dashboardOgImagePath,
  homeOgImagePath,
  OG_CONTENT_TYPE,
  OG_HEIGHT,
  OG_WIDTH,
} from "../src/og.ts";
import type { Dashboard, Manifest } from "../src/registry.ts";
import { dashboardHead, homeHead, siteURL } from "../src/seo.ts";

function structured(head: ReturnType<typeof homeHead>) {
  return JSON.parse(head.script![0]!.innerHTML!);
}

function expectOgImage(head: ReturnType<typeof homeHead>, url: string) {
  expect(head.meta).toEqual(
    expect.arrayContaining([
      { property: "og:image", content: url },
      { property: "og:image:type", content: OG_CONTENT_TYPE },
      { property: "og:image:width", content: String(OG_WIDTH) },
      { property: "og:image:height", content: String(OG_HEIGHT) },
      { property: "og:image:alt", content: head.title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: url },
      { name: "twitter:image:alt", content: head.title },
    ]),
  );
}

describe("search metadata", () => {
  it("lists all canonical detail URLs in collection structured data", () => {
    const head = homeHead(manifest);
    expect(head.link?.filter(({ rel }) => rel === "canonical")).toEqual([
      { rel: "canonical", href: "https://awesome.metrix.bar/" },
    ]);
    expect(head.link).toContainEqual({
      rel: "alternate",
      type: "application/rss+xml",
      title: manifest.registry.name,
      href: siteURL(manifest, "/rss.xml"),
    });
    expect(head.title).toBe("Metrix.Bar dashboards | Awesome.Metrix.Bar");
    expectOgImage(head, siteURL(manifest, homeOgImagePath()));
    const collection = structured(head)["@graph"][1];
    expect(collection.mainEntity.numberOfItems).toBe(manifest.registry.dashboards.length);
    expect(collection.mainEntity.itemListElement.map((item: { url: string }) => item.url)).toEqual(
      sortedDashboards(manifest).map(({ id }) => siteURL(manifest, dashboardPath(id))),
    );
  });

  it("gives each dashboard a unique title, canonical, social metadata and truthful release data", () => {
    const titles = new Set<string>();
    for (const dashboard of manifest.registry.dashboards) {
      const head = dashboardHead(dashboard, manifest);
      titles.add(head.title!);
      const url = siteURL(manifest, dashboardPath(dashboard.id));
      expect(head.link?.filter(({ rel }) => rel === "canonical")).toEqual([
        { rel: "canonical", href: url },
      ]);
      expect(head.meta).toContainEqual({ property: "og:url", content: url });
      expectOgImage(head, siteURL(manifest, dashboardOgImagePath(dashboard.id)));
      const [app, breadcrumb, page, website] = structured(head)["@graph"];
      expect(app.softwareVersion).toBe(dashboard.version);
      expect(app.downloadUrl).toBe(new URL(dashboard.file, manifest.registryURL).href);
      expect(app.isBasedOn).toBe(dashboard.source);
      if (dashboard.author)
        expect(app.author).toEqual({
          "@type": "Person",
          name: dashboard.author,
          url: `https://github.com/${encodeURIComponent(dashboard.author)}`,
        });
      if (dashboard.license && dashboard.license !== "UNLICENSED")
        expect(app.license).toBe(
          `https://spdx.org/licenses/${encodeURIComponent(dashboard.license)}.html`,
        );
      else expect(app).not.toHaveProperty("license");
      expect(page).toMatchObject({
        "@type": "WebPage",
        "@id": url,
        mainEntity: { "@id": app["@id"] },
        breadcrumb: { "@id": breadcrumb["@id"] },
        isPartOf: { "@id": website["@id"] },
      });
      expect(app["@id"]).not.toBe(page["@id"]);
      expect(app.mainEntityOfPage).toEqual({ "@id": page["@id"] });
      expect(app).not.toHaveProperty("aggregateRating");
      expect(app).not.toHaveProperty("offers");
      const previews = dashboardPreviews(dashboard, manifest);
      if (previews.length) {
        expect(app.screenshot).toEqual(previews.map((preview) => siteURL(manifest, preview.path)));
      } else {
        expect(app).not.toHaveProperty("screenshot");
      }
    }
    expect(titles.size).toBe(manifest.registry.dashboards.length);
  });

  it.each(locales)(
    "connects %s pages to the same dashboard with localized social metadata",
    (locale) => {
      const dashboard = manifest.registry.dashboards[0]!;
      const home = homeHead(manifest, locale);
      const detail = dashboardHead(dashboard, manifest, locale);
      const [app, , page] = structured(detail)["@graph"];
      expect(app["@id"]).toBe(structured(dashboardHead(dashboard, manifest))["@graph"][0]["@id"]);
      expect(page.inLanguage).toBe(locale);
      expect(page.url).toBe(siteURL(manifest, dashboardPath(dashboard.id, locale)));
      const previews = dashboardPreviews(dashboard, manifest, locale);
      if (previews.length) {
        expect(app.screenshot).toEqual(previews.map((preview) => siteURL(manifest, preview.path)));
      }
      expect(home.meta).toContainEqual({
        property: "og:image",
        content: siteURL(manifest, homeOgImagePath(locale)),
      });
      expect(detail.meta).toContainEqual({
        property: "og:image",
        content: siteURL(manifest, dashboardOgImagePath(dashboard.id)),
      });
      for (const head of [home, detail]) {
        const current = head.meta!.filter(({ property }) => property === "og:locale");
        expect(current).toHaveLength(1);
        expect(current[0]!.content).toMatch(/^[a-z]{2}_[A-Z]{2}$/);
        expect(current[0]!.content!.split("_")[0]).toBe(locale.split("-")[0]);
        if (locale === "zh-Hans") expect(current[0]!.content).toBe("zh_CN");
        if (locale === "zh-Hant") expect(current[0]!.content).toBe("zh_TW");
        if (locale === "pt") expect(current[0]!.content).toBe("pt_BR");
        expect(head.link).toContainEqual({
          rel: "alternate",
          hreflang: locale,
          href: siteURL(
            manifest,
            localePath(head === home ? "/" : dashboardPath(dashboard.id), locale),
          ),
        });
      }
    },
  );

  it("omits missing authors, source links and license declarations", () => {
    const dashboard: Dashboard = { ...manifest.registry.dashboards[0]! };
    delete dashboard.author;
    delete dashboard.source;
    delete dashboard.license;
    const app = structured(dashboardHead(dashboard, manifest))["@graph"][0];
    for (const property of ["author", "isBasedOn", "license"])
      expect(app).not.toHaveProperty(property);
  });

  it("escapes script-closing text while preserving valid JSON-LD", () => {
    const custom: Manifest = structuredClone(manifest);
    const dashboard = {
      ...custom.registry.dashboards[0]!,
      description: '</script><script>alert("x")</script>',
    };
    delete custom.dashboardDescriptions?.[dashboard.id];
    const fallbackHead = dashboardHead(dashboard, custom);
    expect(fallbackHead.script![0]!.innerHTML).not.toContain("<");
    expect(structured(fallbackHead)["@graph"][0].description).toBe(dashboard.description);

    custom.dashboardDescriptions = {
      ...custom.dashboardDescriptions,
      [dashboard.id]: {
        en: {
          summary: '</script><script>alert("curated")</script>',
          overview: "Curated overview text for escaping test.",
          highlights: ["First highlight item", "Second highlight item"],
          requirements: "Requires nothing.",
        },
      },
    };
    const curatedHead = dashboardHead(dashboard, custom);
    expect(curatedHead.script![0]!.innerHTML).not.toContain("<");
    expect(structured(curatedHead)["@graph"][0].description).toBe(
      '</script><script>alert("curated")</script>',
    );
  });
});
