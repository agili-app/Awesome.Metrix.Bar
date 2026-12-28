import { createElement } from "react";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import generated from "../.generated/manifest.json";
import HomePage from "../src/pages/index.island.tsx";
import { installLink, registryLink } from "../src/metrix.ts";
import { baseLocale, dashboardPath } from "../src/i18n.ts";
import type { Dashboard, Manifest } from "../src/registry.ts";
import { DashboardCard } from "../src/views/dashboard.tsx";
import { DashboardDetail } from "../src/views/detail.tsx";
import { Home } from "../src/views/home.tsx";

const manifest: Manifest = generated;
const renderHome = (manifest: Manifest) => renderToStaticMarkup(createElement(Home, { manifest }));
const renderCard = (dashboard: Dashboard, manifest: Manifest) =>
  renderToStaticMarkup(createElement(DashboardCard, { dashboard, manifest, locale: baseLocale }));
const renderDetail = (dashboard: Dashboard, manifest: Manifest) =>
  renderToStaticMarkup(createElement(DashboardDetail, { dashboard, manifest }));

describe("catalog and dashboard pages", () => {
  it("renders a complete linked catalog with interactive controls", () => {
    const body = renderToStaticMarkup(createElement(HomePage));
    expect(body).toContain("A registry of dashboards for Metrix.Bar.");
    expect(body).toContain(manifest.registry.name);
    expect(body).toContain(manifest.registryURL);
    for (const dashboard of manifest.registry.dashboards) {
      expect(body).toContain(`href="${dashboardPath(dashboard.id)}"`);
      expect(body).toContain(`href="${installLink(dashboard.id, manifest.registryURL)}"`);
    }
    expect(body).toContain(`href="${registryLink(manifest.registryURL)}"`);
    const page = JSDOM.fragment(body);
    expect(page.querySelector('footer a[href="/rss.xml"]')?.textContent).toBe("RSS");
    const headerLinks = Array.from(page.querySelectorAll("header nav > ul > li > a")).map(
      (element) => element.getAttribute("href"),
    );
    expect(headerLinks).toEqual([
      "/#dashboards",
      "https://metrix.bar/",
      "https://github.com/agili-app/Awesome.Metrix.Bar",
      "https://agili.app/discord/metrix-bar",
      "https://agili.app/telegram",
    ]);
    expect(page.querySelector("header [data-command-search]")?.getAttribute("aria-label")).toBe(
      "Search",
    );
    expect(
      page.querySelectorAll('header [data-language-picker] [data-slot="menu-trigger"] svg'),
    ).toHaveLength(1);
    expect(
      page
        .querySelector('header [data-language-picker] [data-slot="menu-trigger"]')
        ?.textContent.trim(),
    ).toBe("");
    const inputNodes = page.querySelectorAll('input[name="registry-url"]');
    expect(inputNodes).toHaveLength(1);
    const input = inputNodes[0]!;
    expect(input.getAttribute("id")).toBeTruthy();
    expect(input.hasAttribute("readonly")).toBe(true);
    expect(input.getAttribute("value")).toBe(manifest.registryURL);
    expect(page.querySelector(`label[for="${input.getAttribute("id")}"]`)?.textContent).toContain(
      "Settings → Registries",
    );
    expect(page.querySelectorAll(`[data-copy-value="${manifest.registryURL}"]`)).toHaveLength(1);
    const addRegistry = Array.from(page.querySelectorAll("a[data-slot=button]")).find(
      (element) => element.textContent === "Add registry",
    )!;
    expect(addRegistry.getAttribute("href")).toBe(registryLink(manifest.registryURL));
    expect(addRegistry.getAttribute("role")).toBeNull();
    const controlsNodes = page.querySelectorAll("[data-catalog-controls]");
    expect(controlsNodes).toHaveLength(1);
    const controls = controlsNodes[0]!;
    expect(controls.querySelectorAll('input[type="search"]')).toHaveLength(1);
    expect(controls.querySelector('[data-slot="toggle-group"]')?.getAttribute("aria-label")).toBe(
      "Category",
    );
    expect(controls.querySelector('[data-slot="toggle"][data-pressed]')?.textContent).toContain(
      "All",
    );
    expect(controls.querySelector('[data-slot="select-trigger"]')?.textContent).toContain(
      "Default (weighted stars)",
    );
    const firstCard = page.querySelector(".dashboard-card")!;
    expect(firstCard.getAttribute("data-dashboard-id")).toBeTruthy();
    expect(firstCard.getAttribute("data-category")).toBeTruthy();
    expect(firstCard.getAttribute("data-default-order")).toBe("0");
  });

  it.each([1234, 0, null, Number.MAX_SAFE_INTEGER])(
    "renders a local SVG badge with original project stars: %s",
    (stars) => {
      const custom = structuredClone(manifest);
      const dashboard = custom.registry.dashboards.find(({ id }) => id === "magpie")!;
      const repository = "thedavidweng/metrix-bar";
      custom.projectStars[repository] = stars;
      const page = JSDOM.fragment(renderCard(dashboard, custom));
      const badge = page.querySelector(".project-stars")!;
      const value = stars?.toLocaleString("en-US") ?? "—";
      expect(badge.getAttribute("href")).toBe(`https://github.com/${repository}`);
      expect(badge.getAttribute("aria-label")).toBe(
        stars === null
          ? `${repository}: GitHub stars unavailable`
          : `${repository}: ${value} GitHub stars`,
      );
      expect(badge.querySelectorAll("svg[aria-hidden=true]")).toHaveLength(1);
      expect(badge.querySelector("text")?.textContent).toBe(value);
      expect(badge.querySelectorAll("img")).toHaveLength(0);
    },
  );

  it("escapes upstream names, descriptions, setup text and attributes", () => {
    const custom = structuredClone(manifest);
    custom.registry.name = "Another collection";
    custom.registryURL = "https://registry.example/dashboards/index.json";
    const dashboard = custom.registry.dashboards[0]!;
    dashboard.name = '<script>alert("name")</script>';
    dashboard.author = '<img src=x onerror="alert(1)">';
    dashboard.homepage = 'https://example.com/?q=" onclick="alert(1)';
    dashboard.description = "<strong>Untrusted summary</strong>";
    dashboard.docs = '<script>alert("docs")</script>\nSetup instructions';
    delete custom.dashboardDescriptions?.[dashboard.id];
    expect(renderHome(custom)).toContain("Another collection");
    const body = renderDetail(dashboard, custom);
    expect(body).toContain("&lt;script&gt;");
    expect(body).not.toContain("<script");
    expect(body).not.toContain("<img src=x");
    expect(body).not.toContain("<strong>");
    expect(body).toContain("&lt;strong&gt;Untrusted summary&lt;/strong&gt;");
    expect(body).toContain("Setup instructions");
    expect(body).not.toContain('" onclick="');

    custom.dashboardDescriptions = {
      ...custom.dashboardDescriptions,
      [dashboard.id]: {
        en: {
          summary: "<em>Curated summary</em>",
          overview: "<script>alert(1)</script> Overview text",
          highlights: ["<b>First highlight</b>", "Second highlight"],
          requirements: "<i>Local only</i>",
        },
      },
    };
    const curatedBody = renderDetail(dashboard, custom);
    expect(curatedBody).not.toContain("<em>");
    expect(curatedBody).not.toContain("<b>");
    expect(curatedBody).not.toContain("<i>");
    expect(curatedBody).toContain("&lt;em&gt;Curated summary&lt;/em&gt;");
    expect(curatedBody).toContain("&lt;b&gt;First highlight&lt;/b&gt;");
    expect(curatedBody).toContain("&lt;i&gt;Local only&lt;/i&gt;");
  });

  it("preserves install and direct-download actions on every detail page", () => {
    for (const dashboard of manifest.registry.dashboards) {
      const body = renderDetail(dashboard, manifest);
      const page = JSDOM.fragment(body);
      expect(page.querySelector("h1")?.textContent).toBe(dashboard.name);
      const download = page.querySelector("a[download]")!;
      expect(download.getAttribute("href")).toBe(`/dashboards/${dashboard.file}`);
      expect(download.textContent).toBe("Download .bar");
      expect(download.getAttribute("role")).toBeNull();
      expect(page.querySelectorAll("a[data-slot=button]")).toHaveLength(2);
      const link = new URL(installLink(dashboard.id, manifest.registryURL));
      expect(link.hostname).toBe("install");
      expect(link.pathname).toBe(`/${dashboard.id}`);
      expect(link.searchParams.get("registry_url")).toBe(manifest.registryURL);
      expect(page.querySelector("a[data-slot=button]")?.getAttribute("href")).toBe(link.href);
      expect(page.querySelector("a[data-slot=button]")?.getAttribute("role")).toBeNull();
      expect(body).not.toContain("<script");
    }
  });

  it("encodes nested registry URLs once", () => {
    const index = "https://registry.example/index.json?channel=a%2Fb&lang=en";
    expect(new URL(registryLink(index)).searchParams.get("url")).toBe(index);
    expect(new URL(installLink("cpu-load", index)).searchParams.get("registry_url")).toBe(index);
  });

  it("renders plain-text setup, license and optional metadata without inventing values", () => {
    const dashboard = {
      ...manifest.registry.dashboards[0]!,
      docs: "First step\n\nSecond step",
      license: "UNLICENSED",
    };
    const body = renderDetail(dashboard, manifest);
    expect(body).toContain("First step\n\nSecond step");
    expect(body).toContain("Not declared");
    expect(body).toContain("Source code");
    expect(body).toContain(dashboard.sha256);
    const minimal: Dashboard = {
      id: "minimal",
      name: "Minimal",
      file: "files/minimal.bar",
      protocol_version: "0",
      version: "1.0.0",
      sha256: "a".repeat(64),
    };
    const plain = renderDetail(minimal, manifest);
    expect(plain).not.toContain("<img");
    expect(plain).not.toContain("undefined");
    const page = JSDOM.fragment(plain);
    expect(page.querySelectorAll("#overview")).toHaveLength(0);
    expect(page.querySelectorAll("#setup")).toHaveLength(0);
    expect(plain).toContain(minimal.sha256);
  });

  it("renders local author avatars and only embedded or mapped dashboard icons", () => {
    const custom = structuredClone(manifest);
    const dashboard = custom.registry.dashboards.find(({ id }) => id === "komari")!;
    expect(renderCard(dashboard, custom)).toContain('src="/avatars/baranwang.webp"');
    for (const icon of ["chart.bar.xaxis", "https://unmapped.example/icon.svg"]) {
      dashboard.icon = icon;
      expect(
        JSDOM.fragment(renderCard(dashboard, custom)).querySelectorAll(".dashboard-icon"),
      ).toHaveLength(0);
    }
    dashboard.icon = "https://awesome.metrix.bar/dashboards/icons/pinned";
    custom.assets["/dashboards/icons/pinned"] = {
      url: "https://upstream.example/icon.svg",
      sha256: "a".repeat(64),
      contentType: "image/svg+xml",
    };
    delete custom.dashboardPreviews[dashboard.id];
    const card = JSDOM.fragment(renderCard(dashboard, custom));
    const coverNodes = card.querySelectorAll('img[src="/dashboards/icons/pinned"]');
    expect(coverNodes).toHaveLength(1);
    const cover = coverNodes[0]!;
    expect(cover.closest("a")?.getAttribute("href")).toBe(dashboardPath(dashboard.id));
    expect(card.querySelectorAll("[data-preview-trigger]")).toHaveLength(0);
  });

  it("renders theme-aware and localized previews on detail pages and first preview cover on catalog cards", () => {
    const beszel = manifest.registry.dashboards.find(({ id }) => id === "beszel")!;
    const card = JSDOM.fragment(renderCard(beszel, manifest));
    expect(card.querySelectorAll(".dashboard-preview-cover img")).toHaveLength(1);
    expect(card.querySelector(".dashboard-preview-cover img")?.getAttribute("src")).toBe(
      manifest.dashboardPreviews.beszel![0]!.path,
    );
    expect(
      card
        .querySelector('.dashboard-preview-cover source[media="(prefers-color-scheme: dark)"]')
        ?.getAttribute("srcset"),
    ).toBe(manifest.dashboardPreviews.beszel![0]!.dark!.path);

    const detail = JSDOM.fragment(renderDetail(beszel, manifest));
    expect(detail.querySelectorAll(".dashboard-previews img")).toHaveLength(4);
    expect(
      Array.from(detail.querySelectorAll(".dashboard-previews a")).map((node) =>
        node.getAttribute("href"),
      ),
    ).toEqual(manifest.dashboardPreviews.beszel!.map(({ path }) => path));
    expect(
      Array.from(detail.querySelectorAll(".dashboard-previews figure")).map((node) =>
        node.querySelector('source[media="(prefers-color-scheme: dark)"]')?.getAttribute("srcset"),
      ),
    ).toEqual(manifest.dashboardPreviews.beszel!.map((preview) => preview.dark?.path));

    const zhDetail = JSDOM.fragment(
      renderToStaticMarkup(
        createElement(DashboardDetail, { dashboard: beszel, manifest, locale: "zh-Hans" }),
      ),
    );
    expect(
      Array.from(zhDetail.querySelectorAll(".dashboard-previews img")).map((node) =>
        node.getAttribute("src"),
      ),
    ).toEqual([
      manifest.dashboardPreviews.beszel![0]!.locales!["zh-Hans"]!.path,
      manifest.dashboardPreviews.beszel![1]!.locales!["zh-Hans"]!.path,
      manifest.dashboardPreviews.beszel![2]!.locales!["zh-Hans"]!.path,
      manifest.dashboardPreviews.beszel![3]!.path,
    ]);
    expect(
      Array.from(zhDetail.querySelectorAll(".dashboard-previews figure")).map((node) =>
        node.querySelector('source[media="(prefers-color-scheme: dark)"]')?.getAttribute("srcset"),
      ),
    ).toEqual([
      manifest.dashboardPreviews.beszel![0]!.locales!["zh-Hans"]!.dark!.path,
      undefined,
      manifest.dashboardPreviews.beszel![2]!.locales!["zh-Hans"]!.dark!.path,
      manifest.dashboardPreviews.beszel![3]!.dark!.path,
    ]);

    const withoutPreviews = manifest.registry.dashboards.find(({ id }) => id === "komari")!;
    expect(
      JSDOM.fragment(renderCard(withoutPreviews, manifest)).querySelectorAll(
        ".dashboard-preview-cover",
      ),
    ).toHaveLength(0);
    expect(
      JSDOM.fragment(renderDetail(withoutPreviews, manifest)).querySelectorAll(
        ".dashboard-previews",
      ),
    ).toHaveLength(0);
  });
});
