import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { agentDocuments } from "../src/agents/documents.ts";
import { AGENT_HEADERS } from "../src/agents/http.ts";
import { markdownFilePath, markdownPage } from "../src/agents/markdown.ts";
import { dashboardPath, locales, localePath, prefixedLocales } from "../src/i18n.ts";
import { ASSET_CACHE, MEDIA_CACHE, PAGE_CACHE, siteURL, type Manifest } from "../src/registry.ts";
import { buildRssFeed, RSS_CONTENT_TYPE } from "../src/rss.ts";
import { languageAlternates } from "../src/seo.ts";
import { cacheDir } from "./download.ts";
import { pruneDirectory, writeAtomic } from "./files.ts";
import { sha256 } from "./registry.ts";

const root = resolve(import.meta.dirname, "..");

function escapeXML(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

export function buildRobotsTxt(manifest: Manifest): string {
  return `User-agent: *
Allow: /
Content-Signal: search=yes, ai-input=yes
Sitemap: ${siteURL(manifest, "/sitemap.xml")}
`;
}

export function buildSitemapXml(manifest: Manifest): string {
  const paths = ["/", ...manifest.registry.dashboards.map(({ id }) => dashboardPath(id))];
  const urls = locales
    .flatMap((locale) =>
      paths.map((path) => {
        const alternates = languageAlternates(manifest, path)
          .map(
            ({ hreflang, href }) =>
              `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeXML(href)}"/>`,
          )
          .join("");
        return `<url><loc>${escapeXML(siteURL(manifest, localePath(path, locale)))}</loc>${alternates}</url>`;
      }),
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>
`;
}

interface HeaderRuleEntry {
  path: string;
  lines: string[];
}

function headerRule(path: string, lines: string[]): HeaderRuleEntry {
  return { path, lines };
}

function pageRule(path: string): HeaderRuleEntry {
  return headerRule(path, [
    "! Cache-Control",
    "! X-Robots-Tag",
    `Cache-Control: ${PAGE_CACHE}`,
    `Link: ${AGENT_HEADERS.Link}`,
    `Content-Signal: ${AGENT_HEADERS["Content-Signal"]}`,
  ]);
}

function agentDocumentRule(path: string, contentType: string): HeaderRuleEntry {
  return headerRule(path, [
    "! Cache-Control",
    "! X-Robots-Tag",
    "! Link",
    "! Content-Signal",
    `Content-Type: ${contentType}`,
    `Cache-Control: ${PAGE_CACHE}`,
    "Access-Control-Allow-Origin: *",
    `Link: ${AGENT_HEADERS.Link}`,
    `Content-Signal: ${AGENT_HEADERS["Content-Signal"]}`,
  ]);
}

export function buildStaticHeaders(manifest: Manifest): string {
  const iconRules = Object.entries(manifest.assets)
    .filter(([path]) => path.startsWith("/dashboards/icons/"))
    .map(([path, asset]) => headerRule(path, [`Content-Type: ${asset.contentType}`]));

  // Cloudflare stores _headers rules in a JSON object and evaluates them in ASCII key order at
  // the edge. Keep "/*" limited to universal headers and emit rules in ASCII key order so local
  // Miniflare preview and production edge produce identical headers.
  const entries: HeaderRuleEntry[] = [
    headerRule("/*", ["X-Content-Type-Options: nosniff"]),
    // Safe default for unknown/404 paths that never collides with "/" or "/.well-known/*".
    headerRule("/:first", ["Cache-Control: no-store", "X-Robots-Tag: noindex"]),
    ...prefixedLocales.map((locale) =>
      headerRule(`/${locale}/*`, ["Cache-Control: no-store", "X-Robots-Tag: noindex"]),
    ),
    // Prerendered HTML catalog and dashboard detail pages.
    pageRule("/"),
    ...prefixedLocales.map((locale) => pageRule(`/${locale}`)),
    pageRule("/dashboards/:id"),
    ...prefixedLocales.map((locale) => pageRule(`/${locale}/dashboards/:id`)),
    // Static media and fingerprinted assets.
    headerRule("/avatars/*", [`Cache-Control: ${MEDIA_CACHE}`]),
    headerRule("/previews/*", [`Cache-Control: ${MEDIA_CACHE}`]),
    headerRule("/og/*", [`Cache-Control: ${MEDIA_CACHE}`]),
    headerRule("/assets/*", [`Cache-Control: ${ASSET_CACHE}`]),
    // Registry JSON, immutable .bar packages, and pinned remote icons.
    headerRule("/dashboards/index.json", [
      "! Cache-Control",
      "! X-Robots-Tag",
      "! Link",
      "! Content-Signal",
      "Content-Type: application/json; charset=utf-8",
      `Cache-Control: ${PAGE_CACHE}`,
      "X-Robots-Tag: noindex",
    ]),
    headerRule("/dashboards/files/*", [
      "Content-Type: application/octet-stream",
      `Cache-Control: ${ASSET_CACHE}`,
      "X-Robots-Tag: noindex",
    ]),
    headerRule("/dashboards/icons/*", [`Cache-Control: ${ASSET_CACHE}`]),
    ...iconRules,
    // Feed and crawl metadata.
    headerRule("/robots.txt", [
      "! Cache-Control",
      "! X-Robots-Tag",
      "Content-Type: text/plain; charset=utf-8",
      `Cache-Control: ${PAGE_CACHE}`,
    ]),
    headerRule("/rss.xml", [
      "! Cache-Control",
      "! X-Robots-Tag",
      `Content-Type: ${RSS_CONTENT_TYPE}`,
      `Cache-Control: ${PAGE_CACHE}`,
    ]),
    headerRule("/sitemap.xml", [
      "! Cache-Control",
      "! X-Robots-Tag",
      "Content-Type: application/xml; charset=utf-8",
      `Cache-Control: ${PAGE_CACHE}`,
    ]),
    // Agent discovery documents.
    agentDocumentRule("/llms.txt", "text/plain; charset=utf-8"),
    agentDocumentRule("/llms-full.txt", "text/plain; charset=utf-8"),
    agentDocumentRule("/openapi.json", "application/vnd.oai.openapi+json; charset=utf-8"),
    agentDocumentRule("/.well-known/agent-skills/index.json", "application/json; charset=utf-8"),
    agentDocumentRule(
      "/.well-known/agent-skills/metrix-dashboards/SKILL.md",
      "text/markdown; charset=utf-8",
    ),
    agentDocumentRule(
      "/.well-known/api-catalog",
      'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"; charset=utf-8',
    ),
    agentDocumentRule("/.well-known/ai-catalog.json", "application/json; charset=utf-8"),
    // Static Markdown mirrors (explicit rules so they sort after /:first and /dashboards/:id).
    agentDocumentRule("/index.md", "text/markdown; charset=utf-8"),
    ...prefixedLocales.map((locale) =>
      agentDocumentRule(`/${locale}.md`, "text/markdown; charset=utf-8"),
    ),
    agentDocumentRule("/dashboards/:id.md", "text/markdown; charset=utf-8"),
    ...prefixedLocales.map((locale) =>
      agentDocumentRule(`/${locale}/dashboards/:id.md`, "text/markdown; charset=utf-8"),
    ),
  ];

  entries.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  const rules = entries.map(({ path, lines }) =>
    [path, ...lines.map((line) => `  ${line}`)].join("\n"),
  );
  return `${rules.join("\n\n")}\n`;
}

export interface BuildStaticOptions {
  publicDir?: string;
  downloadsDir?: string;
}

export async function buildStaticFiles(
  manifest: Manifest,
  ogSizes: Record<string, number>,
  {
    publicDir = join(root, "public"),
    downloadsDir = join(cacheDir, "downloads"),
  }: BuildStaticOptions = {},
): Promise<string[]> {
  const indexBody = `${JSON.stringify(manifest.registry, null, 2)}\n`;
  const documents = await agentDocuments(manifest);
  const textFiles = new Map<string, string>([
    ["dashboards/index.json", indexBody],
    ["robots.txt", buildRobotsTxt(manifest)],
    ["rss.xml", buildRssFeed(manifest, ogSizes)],
    ["sitemap.xml", buildSitemapXml(manifest)],
  ]);

  for (const [path, document] of Object.entries(documents)) {
    textFiles.set(path.slice(1), document.body);
  }

  for (const locale of locales) {
    const pagePaths = [
      localePath("/", locale),
      ...manifest.registry.dashboards.map(({ id }) => dashboardPath(id, locale)),
    ];
    for (const pagePath of pagePaths) {
      const body = markdownPage(manifest, pagePath);
      if (body !== undefined) {
        textFiles.set(markdownFilePath(pagePath).slice(1), body);
      }
    }
  }

  const binaryFiles = new Map<string, Uint8Array>();
  for (const [assetPath, asset] of Object.entries(manifest.assets)) {
    const extension = assetPath.startsWith("/dashboards/icons/") ? "icon" : "bar";
    const cachedPath = join(downloadsDir, `${asset.sha256}.${extension}`);
    const bytes = new Uint8Array(await readFile(cachedPath));
    if (sha256(bytes) !== asset.sha256) {
      throw new Error(`SHA-256 mismatch for cached static asset: ${assetPath}`);
    }
    binaryFiles.set(assetPath.slice(1), bytes);
  }

  await Promise.all([
    ...[...textFiles.entries()].map(([relativePath, body]) =>
      writeAtomic(join(publicDir, relativePath), body),
    ),
    ...[...binaryFiles.entries()].map(([relativePath, bytes]) =>
      writeAtomic(join(publicDir, relativePath), bytes),
    ),
  ]);

  const allRelative = new Set<string>([...textFiles.keys(), ...binaryFiles.keys()]);
  const managedSubdirs = ["dashboards", ".well-known", ...prefixedLocales];
  await Promise.all(
    managedSubdirs.map((subdir) => {
      const prefix = `${subdir}/`;
      const expected = new Set<string>(
        [...allRelative]
          .filter((file) => file.startsWith(prefix))
          .map((file) => file.slice(prefix.length)),
      );
      return pruneDirectory(join(publicDir, subdir), expected);
    }),
  );

  return [...allRelative].sort();
}

async function addNoIndexTo404(filePath: string): Promise<void> {
  if (!existsSync(filePath)) return;
  const html = await readFile(filePath, "utf8");
  if (html.includes('name="robots"')) return;
  const updated = html.replace("<head>", '<head>\n    <meta name="robots" content="noindex" />');
  await writeAtomic(filePath, updated);
}

export async function finalizeStaticCloudflareOutput(
  projectRoot: string,
  manifest: Manifest,
  workerSettings: {
    name: string;
    compatibilityDate: string;
    workersDev?: boolean;
    previewUrls?: boolean;
  },
): Promise<void> {
  const headers = buildStaticHeaders(manifest);
  const clientDir = join(projectRoot, "dist/client");
  const workerDir = join(projectRoot, ".cloudflare/output/v1/workers/default");
  const assetsDir = join(workerDir, "assets");
  const bundleDir = join(workerDir, "bundle");
  const workerConfigPath = join(workerDir, "worker.config.json");

  if (!existsSync(join(assetsDir, "dashboards/index.json"))) {
    throw new Error(`Missing dashboard index in Cloudflare assets: ${assetsDir}`);
  }

  const assetsOnlyConfig = {
    name: workerSettings.name,
    compatibilityDate: workerSettings.compatibilityDate,
    assets: {
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "404-page",
    },
    workersDev: workerSettings.workersDev ?? false,
    previewUrls: workerSettings.previewUrls ?? false,
  };

  await Promise.all([
    writeAtomic(join(clientDir, "_headers"), headers),
    writeAtomic(join(assetsDir, "_headers"), headers),
    addNoIndexTo404(join(clientDir, "404.html")),
    addNoIndexTo404(join(assetsDir, "404.html")),
    rm(bundleDir, { recursive: true, force: true }),
    writeAtomic(workerConfigPath, `${JSON.stringify(assetsOnlyConfig, null, 2)}\n`),
  ]);
}

if (import.meta.main) {
  const [manifestRaw, ogRaw] = await Promise.all([
    readFile(join(root, ".generated/manifest.json"), "utf8"),
    readFile(join(root, ".generated/og.json"), "utf8"),
  ]);
  const manifest = JSON.parse(manifestRaw) as Manifest;
  const ogSizes = JSON.parse(ogRaw) as Record<string, number>;
  const files = await buildStaticFiles(manifest, ogSizes);
  console.log(`Generated ${files.length} static public files.`);
}
