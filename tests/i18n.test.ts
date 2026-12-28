import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vite-plus/test";
import manifest from "../.generated/manifest.json";
import { dashboardDescription } from "../src/catalog.ts";
import { baseLocale, dashboardPath, languageNames, locales, localePath } from "../src/i18n.ts";
import * as m from "../src/paraglide/messages.js";
import { dashboardHead, homeHead, siteURL } from "../src/seo.ts";
import { DashboardDetail } from "../src/views/detail.tsx";
import { Home } from "../src/views/home.tsx";
import { ProjectStars } from "../src/views/project-stars.tsx";

const expectedHeadings = {
  en: "A registry of dashboards for Metrix.Bar.",
  "zh-Hans": "Metrix.Bar 看板注册表。",
  "zh-Hant": "Metrix.Bar 看板註冊表。",
  ja: "Metrix.Bar のダッシュボードレジストリ。",
  ko: "Metrix.Bar 대시보드 레지스트리.",
  fr: "Un registre de tableaux de bord pour Metrix.Bar.",
  es: "Un registro de paneles para Metrix.Bar.",
  de: "Eine Registry für Metrix.Bar-Dashboards.",
  pt: "Um registro de painéis para o Metrix.Bar.",
};

describe("localized pages", () => {
  it("keeps English paths stable and preserves deep links when changing languages", () => {
    expect(baseLocale).toBe("en");
    expect(localePath("/")).toBe("/");
    expect(dashboardPath("codex-resets")).toBe("/dashboards/codex-resets");
    expect(localePath("/", "zh-Hans")).toBe("/zh-Hans");
    expect(localePath("/", "zh-Hant")).toBe("/zh-Hant");
    expect(localePath("/fr/dashboards/komari?source=catalog#setup", "ja")).toBe(
      "/ja/dashboards/komari?source=catalog#setup",
    );
    expect(localePath("/de/dashboards/komari", "en")).toBe("/dashboards/komari");
  });

  it("includes every message in every translation catalog", async () => {
    const catalogs = await Promise.all(
      locales.map(
        async (locale) =>
          JSON.parse(
            await readFile(resolve(import.meta.dirname, `../messages/${locale}.json`), "utf8"),
          ) as Record<string, unknown>,
      ),
    );
    for (const catalog of catalogs) {
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(catalogs[0]!).sort());
      expect(
        Object.values(catalog).every((value) =>
          typeof value === "string"
            ? value.trim().length > 0
            : Array.isArray(value) && value.length > 0,
        ),
      ).toBe(true);
    }
    expect(m.dashboard_count({ count: 1 }, { locale: "en" })).toBe("1 dashboard");
    expect(m.dashboard_count({ count: 2 }, { locale: "en" })).toBe("2 dashboards");
    expect(m.dashboard_count({ count: 2 }, { locale: "fr" })).toBe("2 tableaux de bord");
    expect(m.dashboard_count({ count: 2 }, { locale: "ja" })).toBe("2 件のダッシュボード");
  });

  it.each([
    ["en", "GitHub star", "GitHub stars"],
    ["fr", "étoile GitHub", "étoiles GitHub"],
    ["es", "estrella de GitHub", "estrellas de GitHub"],
    ["de", "GitHub-Stern", "GitHub-Sterne"],
    ["pt", "estrela do GitHub", "estrelas do GitHub"],
  ] as const)("uses %s plural rules in star badge labels", (locale, one, other) => {
    for (const [stars, text] of [
      [1, one],
      [2, other],
    ] as const) {
      const page = JSDOM.fragment(
        renderToStaticMarkup(
          createElement(ProjectStars, { repository: "owner/project", stars, locale }),
        ),
      );
      expect(page.querySelector("a")?.getAttribute("aria-label")).toContain(`${stars} ${text}`);
      expect(page.querySelector("svg text")?.textContent).toBe(stars.toLocaleString(locale));
    }
  });

  it.each(locales)(
    "renders complete %s pages with native language navigation and unchanged upstream content",
    (locale) => {
      const home = JSDOM.fragment(renderToStaticMarkup(createElement(Home, { manifest, locale })));
      expect(home.querySelector("h1")?.textContent).toBe(expectedHeadings[locale]);
      const dashboard = manifest.registry.dashboards.find(({ id }) => id === "komari")!;
      const editorial = dashboardDescription(dashboard, manifest, locale)!;
      const page = JSDOM.fragment(
        renderToStaticMarkup(createElement(DashboardDetail, { dashboard, manifest, locale })),
      );
      expect(page.querySelector("main h1")?.textContent).toBe(dashboard.name);
      const downloadPath = locale.startsWith("zh-") ? "/zh/download" : "/download";
      expect(
        page.querySelector(`article a[href="https://metrix.bar${downloadPath}"]`)?.textContent,
      ).toContain(m.download_app({}, { locale }));
      expect(page.querySelector("aside time")?.getAttribute("datetime")).toBe(
        manifest.dashboardUpdatedAt.komari,
      );
      expect(page.querySelector("main")?.textContent).toContain(editorial.summary);
      expect(page.querySelector("main")?.textContent).toContain(editorial.overview);
      for (const highlight of editorial.highlights) {
        expect(page.querySelector("main")?.textContent).toContain(highlight);
      }
      expect(page.querySelector("main")?.textContent).toContain(editorial.requirements);
      expect(page.querySelector("#overview")?.textContent).toBe(m.overview_heading({}, { locale }));
      expect(page.querySelector("main")?.textContent).toContain(dashboard.docs);
      expect(page.querySelector("a[download]")?.getAttribute("href")).toBe(
        new URL(dashboard.file, manifest.registryURL).pathname,
      );
      expect(page.querySelectorAll("script")).toHaveLength(0);
      const languages = Array.from(page.querySelectorAll("header a[hreflang]"));
      expect(languages).toHaveLength(locales.length);
      expect(
        languages
          .find((node) => node.getAttribute("aria-current") === "page")!
          .getAttribute("lang"),
      ).toBe(locale);
      for (const language of locales) {
        const link = languages.find((node) => node.getAttribute("hreflang") === language)!;
        expect(link.getAttribute("href")).toBe(dashboardPath(dashboard.id, language));
        expect(link.getAttribute("lang")).toBe(language);
        expect(link.textContent).toBe(languageNames[language]);
      }
      const triggerNodes = page.querySelectorAll(
        '[data-language-picker] [data-slot="menu-trigger"]',
      );
      expect(triggerNodes).toHaveLength(1);
      const trigger = triggerNodes[0]!;
      expect(trigger.querySelectorAll("svg")).toHaveLength(1);
      expect(trigger.getAttribute("aria-label")).toContain(languageNames[locale]);
      expect(trigger.getAttribute("title")).toBe(trigger.getAttribute("aria-label"));
      expect(page.querySelector("header [data-command-search]")?.getAttribute("aria-label")).toBe(
        m.search_label({}, { locale }),
      );
      expect(
        page
          .querySelector('header a[href="https://agili.app/discord/metrix-bar"]')
          ?.getAttribute("aria-label"),
      ).toBe(m.site_discord_label({}, { locale }));
      expect(
        page
          .querySelector('header a[href="https://agili.app/telegram"]')
          ?.getAttribute("aria-label"),
      ).toBe(m.site_telegram_label({}, { locale }));
      const input = home.querySelector('input[name="registry-url"]')!;
      expect(home.querySelector(`label[for="${input.getAttribute("id")}"]`)?.textContent).toBe(
        m.registry_url_label({}, { locale }),
      );
    },
  );

  it.each(locales)(
    "publishes %s language metadata, matching alternates and localized catalog URLs",
    (locale) => {
      const home = homeHead(manifest, locale);
      expect(home.htmlAttrs).toEqual({ lang: locale, dir: "ltr" });
      expect(home.link).toContainEqual({
        rel: "canonical",
        href: siteURL(manifest, localePath("/", locale)),
      });
      const collection = JSON.parse(home.script![0]!.innerHTML!)["@graph"][1];
      expect(collection.inLanguage).toBe(locale);
      expect(collection.mainEntity.itemListElement[0].url).toContain(
        locale === "en" ? "/dashboards/" : `/${locale}/dashboards/`,
      );
      const dashboard = manifest.registry.dashboards[0]!;
      const detail = dashboardHead(dashboard, manifest, locale);
      expect(detail.htmlAttrs?.lang).toBe(locale);
      expect(
        detail.link?.filter(({ rel, hreflang }) => rel === "alternate" && hreflang),
      ).toHaveLength(locales.length + 1);
      expect(detail.link).toContainEqual({
        rel: "alternate",
        type: "application/rss+xml",
        title: manifest.registry.name,
        href: siteURL(manifest, "/rss.xml"),
      });
      for (const language of locales)
        expect(detail.link).toContainEqual({
          rel: "alternate",
          hreflang: language,
          href: siteURL(manifest, dashboardPath(dashboard.id, language)),
        });
      expect(detail.link).toContainEqual({
        rel: "alternate",
        hreflang: "x-default",
        href: siteURL(manifest, dashboardPath(dashboard.id)),
      });
      expect(JSON.parse(detail.script![0]!.innerHTML!)["@graph"][0].downloadUrl).toBe(
        new URL(dashboard.file, manifest.registryURL).href,
      );
    },
  );

  it("keeps interleaved render calls independent of the previous page language", () => {
    for (const locale of ["ja", "fr", "zh-Hans", "en", "zh-Hant", "ja"] as const) {
      const page = JSDOM.fragment(renderToStaticMarkup(createElement(Home, { manifest, locale })));
      expect(page.querySelector("h1")?.textContent).toBe(expectedHeadings[locale]);
    }
  });
});
