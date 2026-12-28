import assert from "node:assert/strict";
import { avatarPath } from "../src/authors.ts";
import {
  dashboardDescription,
  dashboardPreviews,
  dashboardSummary,
  sortedDashboards,
} from "../src/catalog.ts";
import { dashboardPath, locales, localePath, type Locale } from "../src/i18n.ts";
import { installLink, registryLink } from "../src/metrix.ts";
import * as m from "../src/paraglide/messages.js";
import type { Manifest } from "../src/registry.ts";
import { dashboardHead, homeHead } from "../src/seo.ts";
import { verifyDashboard } from "./html.ts";
import { runConcurrently } from "./http.ts";
import type { createPageVerifier } from "./verify-page.ts";

function verifyLanguages(page: Document, path: string, locale: Locale): void {
  const links = Array.from(page.querySelectorAll("header a[hreflang]"));
  assert.equal(links.length, locales.length, `${path}: missing language links`);
  for (const language of locales) {
    const matches = links.filter((node) => node.getAttribute("hreflang") === language);
    assert.equal(matches.length, 1, `${path}: duplicate or missing ${language} link`);
    const link = matches[0]!;
    assert.equal(link.getAttribute("href"), localePath(path, language));
    assert.equal(link.getAttribute("lang"), language);
    assert(link.textContent.trim(), `${path}: unnamed language link`);
    assert.equal(link.getAttribute("aria-current"), language === locale ? "page" : null);
  }
}

export async function verifyCatalog(
  manifest: Manifest,
  locale: Locale,
  verifyPage: ReturnType<typeof createPageVerifier>,
): Promise<void> {
  const home = await verifyPage(localePath("/", locale), homeHead(manifest, locale));
  assert.equal(home.querySelector("h1")?.textContent, m.hero_heading({}, { locale }));
  assert.equal(home.querySelector("#dashboards")?.textContent, m.catalog_heading({}, { locale }));
  verifyLanguages(home, "/", locale);
  assert(
    home.querySelector(`a[href="${registryLink(manifest.registryURL)}"]`)?.textContent.trim(),
    "Missing add-registry action",
  );
  const cards = Array.from(home.querySelectorAll(".dashboard-card"));
  const dashboards = sortedDashboards(manifest);
  assert.deepEqual(
    cards.map((card) => card.querySelector("h3 a")?.getAttribute("href")),
    dashboards.map(({ id }) => dashboardPath(id, locale)),
    "Catalog cards must follow weighted project stars",
  );
  await runConcurrently([...dashboards.entries()], 6, async ([index, dashboard]) => {
    const card = cards[index]!;
    const path = dashboardPath(dashboard.id, locale);
    const install = `a[href="${installLink(dashboard.id, manifest.registryURL)}"]`;
    assert.equal(
      card.querySelector("h3 a")?.textContent,
      dashboard.name,
      `${dashboard.id}: wrong catalog name`,
    );
    assert.equal(card.querySelector(install)?.textContent, m.install({}, { locale }));
    const expectedSummary = dashboardSummary(dashboard, manifest, locale);
    if (expectedSummary)
      assert(
        card.textContent.includes(expectedSummary),
        `${dashboard.id}: missing catalog description`,
      );
    const repository = manifest.dashboardRepositories[dashboard.id];
    const badge = card.querySelector(".project-stars");
    assert(badge, `${dashboard.id}: missing project stars`);
    assert.equal(
      badge.getAttribute("href"),
      `https://github.com/${repository}`,
      `${dashboard.id}: wrong star repository`,
    );
    assert.equal(
      badge.querySelector("text")?.textContent,
      manifest.projectStars[repository]?.toLocaleString(locale) ?? "—",
      `${dashboard.id}: wrong project star count`,
    );
    assert.equal(badge.querySelectorAll("svg").length, 1, `${dashboard.id}: missing SVG badge`);
    const page = await verifyPage(path, dashboardHead(dashboard, manifest, locale));
    verifyDashboard(
      page,
      dashboard,
      manifest.registryURL,
      dashboardDescription(dashboard, manifest, locale),
    );
    verifyLanguages(page, path, locale);
    assert.equal(
      page.querySelector(`main ${install}`)?.textContent,
      m.install_in_app({}, { locale }),
    );
    assert.equal(page.querySelector("a[download]")?.textContent, m.download_bar({}, { locale }));
    const avatar = dashboard.author && avatarPath(dashboard.author);
    if (avatar)
      assert(
        card.querySelector(`img[src="${avatar}"]`) && page.querySelector(`img[src="${avatar}"]`),
        `${dashboard.id}: missing author avatar`,
      );
    const previews = dashboardPreviews(dashboard, manifest, locale);
    if (previews.length) {
      assert.equal(
        card.querySelectorAll(`.dashboard-preview-cover img[src="${previews[0]!.path}"]`).length,
        1,
        `${dashboard.id}: missing catalog preview cover`,
      );
      assert.equal(
        card
          .querySelector('.dashboard-preview-cover source[media="(prefers-color-scheme: dark)"]')
          ?.getAttribute("srcset"),
        previews[0]!.dark?.path,
        `${dashboard.id}: unexpected dark catalog preview cover`,
      );
      const rendered = Array.from(page.querySelectorAll(".dashboard-previews img")).map((node) =>
        node.getAttribute("src"),
      );
      assert.deepEqual(
        rendered,
        previews.map(({ path }) => path),
        `${dashboard.id}: unexpected detail previews`,
      );
      const renderedDark = Array.from(page.querySelectorAll(".dashboard-previews figure")).map(
        (node) =>
          node
            .querySelector('source[media="(prefers-color-scheme: dark)"]')
            ?.getAttribute("srcset"),
      );
      assert.deepEqual(
        renderedDark,
        previews.map((preview) => preview.dark?.path),
        `${dashboard.id}: unexpected dark detail previews`,
      );
    } else {
      assert.equal(card.querySelectorAll(".dashboard-preview-cover").length, 0);
      assert.equal(page.querySelectorAll(".dashboard-previews").length, 0);
    }
  });
}
