import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import type { HeadDescriptor } from "void";
import { installLink } from "../src/metrix.ts";
import type { Dashboard, DashboardDescription } from "../src/registry.ts";

const { DOMParser } = new JSDOM().window;
export const parser = new DOMParser();

export function isClientEntryScript(src: string, development = false): boolean {
  return development ? src === "/src/client/app.ts" : /^\/assets\/[A-Za-z0-9_.-]+\.js$/.test(src);
}

export function parsePage(
  html: string,
  head: HeadDescriptor,
  url: string,
  development = false,
): Document {
  const page = parser.parseFromString(html, "text/html");
  assert.equal(
    page.documentElement.lang,
    head.htmlAttrs?.lang ?? "en",
    `${url}: missing page language`,
  );
  assert.equal(
    page.querySelector("meta[charset]")?.getAttribute("charset")?.toLowerCase(),
    "utf-8",
  );
  assert.equal(
    page.querySelector("meta[name=viewport]")?.getAttribute("content"),
    "width=device-width, initial-scale=1",
  );
  assert.equal(page.querySelector("title")?.textContent, head.title, `${url}: unexpected title`);
  const canonical = page.querySelectorAll('link[rel="canonical"]');
  assert.equal(canonical.length, 1, `${url}: expected one canonical URL`);
  assert.equal(canonical[0]!.getAttribute("href"), url, `${url}: unexpected canonical URL`);
  const alternates = Array.from(page.querySelectorAll('link[rel="alternate"][hreflang]'));
  const expectedAlternates =
    head.link?.filter((link) => link.rel === "alternate" && Boolean(link.hreflang)) ?? [];
  assert.equal(
    alternates.length,
    expectedAlternates.length,
    `${url}: unexpected alternate languages`,
  );
  for (const link of expectedAlternates) {
    const alternate = alternates.filter((node) => node.getAttribute("hreflang") === link.hreflang);
    assert.equal(alternate.length, 1, `${url}: expected one ${link.hreflang} alternate`);
    assert.equal(
      alternate[0]!.getAttribute("href"),
      link.href,
      `${url}: wrong ${link.hreflang} alternate`,
    );
  }
  const feeds = Array.from(
    page.querySelectorAll('link[rel="alternate"][type="application/rss+xml"]'),
  );
  const expectedFeeds =
    head.link?.filter((link) => link.rel === "alternate" && link.type === "application/rss+xml") ??
    [];
  assert.equal(feeds.length, expectedFeeds.length, `${url}: unexpected RSS alternate links`);
  for (const link of expectedFeeds) {
    const feed = feeds.filter((node) => node.getAttribute("href") === link.href);
    assert.equal(feed.length, 1, `${url}: expected RSS alternate ${link.href}`);
    assert.equal(feed[0]!.getAttribute("title"), link.title, `${url}: wrong RSS alternate title`);
  }
  for (const meta of head.meta ?? []) {
    const attribute = meta.name ? "name" : "property";
    const name = meta.name ?? meta.property;
    if (!name) continue;
    const element = page.querySelectorAll(`meta[${attribute}="${name}"]`);
    assert.equal(element.length, 1, `${url}: expected one ${name} tag`);
    assert.equal(element[0]!.getAttribute("content"), meta.content, `${url}: unexpected ${name}`);
  }
  const structured = page.querySelectorAll('script[type="application/ld+json"]');
  assert.equal(structured.length, 1, `${url}: expected one JSON-LD block`);
  assert.deepEqual(JSON.parse(structured[0]!.textContent), JSON.parse(head.script![0]!.innerHTML!));
  for (const script of page.querySelectorAll("script")) {
    const type = script.getAttribute("type");
    const devTool =
      development &&
      type === "module" &&
      (script.getAttribute("src") === "/@vite/client" ||
        script.textContent.trim().startsWith('import RefreshRuntime from "/@react-refresh"'));
    const clientModule =
      type === "module" &&
      !script.textContent.trim() &&
      isClientEntryScript(script.getAttribute("src") ?? "", development);
    assert(
      type === "application/ld+json" || type === "application/json" || devTool || clientModule,
      `${url}: unexpected script tag`,
    );
  }
  return page;
}

export function verifyDashboard(
  page: ParentNode,
  dashboard: Dashboard,
  registryURL: string,
  description?: DashboardDescription,
): void {
  const mains = page.querySelectorAll("main");
  assert.equal(mains.length, 1, `${dashboard.id}: missing main content`);
  const main = mains[0]!;
  assert.equal(main.querySelectorAll("h1").length, 1, `${dashboard.id}: expected one heading`);
  assert.equal(
    main.querySelector("h1")?.textContent,
    dashboard.name,
    `${dashboard.id}: wrong dashboard name`,
  );
  const expectedContent = description
    ? [
        description.summary,
        description.overview,
        ...description.highlights,
        description.requirements,
        dashboard.docs,
      ]
    : [dashboard.description, dashboard.docs];
  const text = main.textContent;
  for (const content of expectedContent) {
    if (content)
      assert(
        text.includes(content.replaceAll("\r\n", "\n")),
        `${dashboard.id}: missing dashboard content`,
      );
  }
  const install = main.querySelector(`a[href="${installLink(dashboard.id, registryURL)}"]`);
  assert(install?.textContent.trim(), `${dashboard.id}: missing install action label`);
  const download = main.querySelectorAll("a[download]");
  assert.equal(download.length, 1, `${dashboard.id}: expected one download`);
  assert.equal(download[0]!.getAttribute("href"), new URL(dashboard.file, registryURL).pathname);
  assert(download[0]!.textContent.trim(), `${dashboard.id}: missing download action label`);
}
