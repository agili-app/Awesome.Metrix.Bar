import assert from "node:assert/strict";
import { parser } from "./html.ts";
import { parseRssFeed } from "feedsmith";
import { avatarPath } from "../src/authors.ts";
import { dashboardPath, locales, localePath } from "../src/i18n.ts";
import {
  dashboardOgImagePath,
  homeOgImagePath,
  OG_CONTENT_TYPE,
  OG_HEIGHT,
  OG_WIDTH,
} from "../src/og.ts";
import {
  MEDIA_CACHE,
  PAGE_CACHE,
  RSS_PATH,
  siteURL,
  type Manifest,
  type PreviewAsset,
} from "../src/registry.ts";
import { rssDashboards } from "../src/rss.ts";
import { get, runConcurrently, verifyCache } from "./http.ts";
import { detectPreviewImage } from "./image.ts";
import { verifyCatalog } from "./verify-catalog.ts";
import { createPageVerifier } from "./verify-page.ts";
import { sha256 } from "./registry.ts";

async function verifyMediaAsset(
  url: URL,
  contentType: string,
  edgeCache: boolean,
): Promise<Uint8Array> {
  const response = await get(url);
  assert.equal(response.status, 200, `${url.pathname}: media unavailable`);
  assert.equal(response.headers.get("Cache-Control"), MEDIA_CACHE);
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(
    response.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase(),
    contentType,
    `${url.pathname}: unexpected Content-Type`,
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert(bytes.byteLength, `${url.pathname}: empty media`);
  if (edgeCache) await verifyCache(url, sha256(bytes));
  return bytes;
}

export async function verifyPages(
  manifest: Manifest,
  origin: string,
  edgeCache: boolean,
  development = false,
): Promise<void> {
  const verifyPage = createPageVerifier(manifest, origin, edgeCache, development);
  for (const locale of locales) await verifyCatalog(manifest, locale, verifyPage);
  const sitemap = await get(new URL("/sitemap.xml", origin));
  assert.equal(sitemap.status, 200, "Sitemap failed");
  assert.match(sitemap.headers.get("Content-Type") ?? "", /^application\/xml/);
  const xml = parser.parseFromString(await sitemap.text(), "application/xml");
  assert.equal(
    xml.querySelector("urlset")?.getAttribute("xmlns:xhtml"),
    "http://www.w3.org/1999/xhtml",
  );
  const paths = ["/", ...manifest.registry.dashboards.map(({ id }) => dashboardPath(id))];
  const pages = locales.flatMap((locale) =>
    paths.map((path) => ({ path, url: siteURL(manifest, localePath(path, locale)) })),
  );
  const locations = Array.from(xml.querySelectorAll("loc"), (node) => node.textContent);
  assert.deepEqual(
    locations,
    pages.map(({ url }) => url),
    "Sitemap must contain exactly the public pages",
  );
  for (const [index, node] of xml.querySelectorAll("url").entries()) {
    const { path, url } = pages[index]!;
    const alternates = Array.from(node.children)
      .filter(
        (link) => link.namespaceURI === "http://www.w3.org/1999/xhtml" && link.localName === "link",
      )
      .map((link) => ({
        rel: link.getAttribute("rel"),
        hreflang: link.getAttribute("hreflang"),
        href: link.getAttribute("href"),
      }));
    assert.deepEqual(
      alternates,
      [
        ...locales.map((locale) => ({
          rel: "alternate",
          hreflang: locale,
          href: siteURL(manifest, localePath(path, locale)),
        })),
        { rel: "alternate", hreflang: "x-default", href: siteURL(manifest, path) },
      ],
      `${url}: sitemap must link every language variant, including itself and x-default`,
    );
  }
  const robots = await get(new URL("/robots.txt", origin));
  assert.equal(robots.status, 200, "robots.txt failed");
  assert(
    (await robots.text()).includes(`Sitemap: ${siteURL(manifest, "/sitemap.xml")}`),
    "Missing sitemap declaration",
  );
  const rssURL = new URL(RSS_PATH, origin);
  const rssResponse = await get(rssURL);
  assert.equal(rssResponse.status, 200, "RSS feed failed");
  assert.match(rssResponse.headers.get("Content-Type") ?? "", /^application\/rss\+xml(?:;|$)/i);
  assert.equal(rssResponse.headers.get("Cache-Control"), PAGE_CACHE);
  assert.equal(rssResponse.headers.get("X-Content-Type-Options"), "nosniff");
  const rssBody = await rssResponse.text();
  const parsedRss = parseRssFeed(rssBody);
  assert.equal(parsedRss.title, manifest.registry.name, "Unexpected RSS channel title");
  assert.equal(parsedRss.link, siteURL(manifest, "/"), "Unexpected RSS channel link");
  assert(
    parsedRss.atom?.links?.some(
      (link) =>
        link.rel === "self" &&
        link.type === "application/rss+xml" &&
        link.href === siteURL(manifest, RSS_PATH),
    ),
    "Missing RSS self link",
  );
  const expectedRss = rssDashboards(manifest);
  const expectedRssUrls = expectedRss.map(({ id }) => siteURL(manifest, dashboardPath(id)));
  assert.deepEqual(
    parsedRss.items?.map((item) => item.link),
    expectedRssUrls,
    "RSS items must match expected dashboard order",
  );
  assert.deepEqual(
    parsedRss.items?.map((item) => item.guid),
    expectedRssUrls.map((value) => ({ value, isPermaLink: true })),
    "RSS item GUIDs must use canonical dashboard URLs",
  );
  assert.deepEqual(
    parsedRss.items?.map((item) => (item.pubDate ? Date.parse(item.pubDate) : undefined)),
    expectedRss.map(({ id }) => {
      const publishedAt = manifest.dashboardPublishedAt[id];
      return publishedAt ? Date.parse(publishedAt) : undefined;
    }),
    "RSS item publication dates must match dashboard listing timestamps",
  );
  const rssHead = await get(rssURL, { method: "HEAD" });
  assert.equal(rssHead.status, 200, "RSS HEAD failed");
  assert.equal((await rssHead.arrayBuffer()).byteLength, 0, "RSS HEAD returned a body");
  if (edgeCache) await verifyCache(rssURL, sha256(rssBody));
  const authors = [
    ...new Set(
      manifest.registry.dashboards.map(({ author }) => author).filter((name) => name !== undefined),
    ),
  ];
  await runConcurrently(authors, 6, async (author) => {
    const path = avatarPath(author);
    if (!path) return;
    const url = new URL(path, origin);
    const response = await get(url);
    assert.equal(response.status, 200, `${author}: avatar unavailable`);
    assert.equal(response.headers.get("Cache-Control"), MEDIA_CACHE);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert(bytes.byteLength, `${author}: empty avatar`);
    if (edgeCache) await verifyCache(url, sha256(bytes));
  });
  const previews = new Map<string, PreviewAsset>();
  const addPreviewAsset = (asset: PreviewAsset | undefined) => {
    if (asset) previews.set(asset.path, asset);
  };
  for (const items of Object.values(manifest.dashboardPreviews)) {
    for (const preview of items) {
      addPreviewAsset(preview);
      addPreviewAsset(preview.dark);
      for (const localized of Object.values(preview.locales ?? {})) {
        addPreviewAsset(localized);
        addPreviewAsset(localized.dark);
      }
    }
  }
  await runConcurrently([...previews.values()], 6, async (preview) => {
    await verifyMediaAsset(new URL(preview.path, origin), preview.contentType, edgeCache);
  });
  const ogImages = [
    ...locales.map((locale) => homeOgImagePath(locale)),
    ...manifest.registry.dashboards.map(({ id }) => dashboardOgImagePath(id)),
  ];
  const ogByteLengths = new Map<string, number>();
  await runConcurrently(ogImages, 6, async (path) => {
    const bytes = await verifyMediaAsset(new URL(path, origin), OG_CONTENT_TYPE, edgeCache);
    const image = detectPreviewImage(bytes);
    assert.equal(image.contentType, OG_CONTENT_TYPE, `${path}: invalid OG image format`);
    assert.equal(image.width, OG_WIDTH, `${path}: unexpected OG image width`);
    assert.equal(image.height, OG_HEIGHT, `${path}: unexpected OG image height`);
    ogByteLengths.set(path, bytes.byteLength);
  });
  for (const [index, dashboard] of expectedRss.entries()) {
    const ogPath = dashboardOgImagePath(dashboard.id);
    const ogURL = siteURL(manifest, ogPath);
    const ogLength = ogByteLengths.get(ogPath);
    assert(ogLength && ogLength > 0, `${dashboard.id}: missing verified OG image size`);
    assert.deepEqual(
      parsedRss.items?.[index]?.enclosures,
      [{ url: ogURL, length: ogLength, type: OG_CONTENT_TYPE }],
      `${dashboard.id}: RSS enclosure must match dashboard OG image and byte length`,
    );
    assert.deepEqual(
      parsedRss.items?.[index]?.media?.contents,
      [
        {
          url: ogURL,
          fileSize: ogLength,
          type: OG_CONTENT_TYPE,
          medium: "image",
          width: OG_WIDTH,
          height: OG_HEIGHT,
        },
      ],
      `${dashboard.id}: RSS media:content must match dashboard OG image`,
    );
  }
  await runConcurrently(
    [
      "/dashboards/unknown-dashboard",
      "/avatars/unknown",
      "/previews/unknown.png",
      "/og/unknown.png",
      "/og/dashboards/unknown.png",
      "/assets/missing.css",
      "/unknown-page",
      "/it",
      "/en",
      "/zh-CN",
      "/zh-TW",
      "/zh-Hans/dashboards/unknown-dashboard",
      "/zh-Hans/dashboards/index.json",
      "/zh-Hans/rss.xml",
    ],
    6,
    async (path) => {
      const response = await get(new URL(path, origin));
      assert.equal(response.status, 404, `${path}: unknown route must be 404`);
    },
  );
  await runConcurrently(
    ["/unknown-page", "/it", "/en", "/zh-CN", "/zh-TW", "/zh-Hans/rss.xml"],
    6,
    async (path) => {
      const response = await get(new URL(path, origin));
      assert.equal(response.status, 404, `${path}: unknown route must be 404`);
      assert.equal(
        response.headers.get("Cache-Control"),
        "no-store",
        `${path}: errors must not be cached`,
      );
      assert.equal(response.headers.get("X-Robots-Tag"), "noindex");
    },
  );
  await Promise.all(
    ["/", dashboardPath(manifest.registry.dashboards[0]!.id), "/zh-Hans", RSS_PATH].map(
      async (path) => {
        const response = await get(new URL(path, origin), { method: "POST" });
        assert(response.status >= 400, `${path}: unsupported method succeeded`);
      },
    ),
  );
}
