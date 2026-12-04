import { generateRssFeed, type RssFeed } from "feedsmith";
import {
  dashboardDescription,
  dashboardLinks,
  dashboardPreviews,
  dashboardSummary,
} from "./catalog.ts";
import { dashboardPath } from "./i18n.ts";
import {
  dashboardOgImagePath,
  OG_CONTENT_TYPE,
  OG_HEIGHT,
  OG_WIDTH,
  type OgImageSizes,
} from "./og.ts";
import {
  RSS_PATH,
  siteURL,
  type Dashboard,
  type Manifest,
  type PreviewVariant,
} from "./registry.ts";

export { RSS_PATH };
export const RSS_CONTENT_TYPE = "application/rss+xml; charset=utf-8";
export const RSS_DESCRIPTION =
  "Community dashboards for Metrix.Bar. Add one registry to browse and install them all.";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function isSafeHttpURL(value: string | undefined): value is string {
  if (!value || !URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === "https:" || protocol === "http:";
}

function parseTimestamp(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

export function rssDashboards(manifest: Manifest): Dashboard[] {
  const indexById = new Map(manifest.registry.dashboards.map(({ id }, index) => [id, index]));
  return manifest.registry.dashboards.toSorted((a, b) => {
    const timeA = parseTimestamp(manifest.dashboardPublishedAt[a.id]);
    const timeB = parseTimestamp(manifest.dashboardPublishedAt[b.id]);
    if (timeA !== undefined && timeB !== undefined && timeA !== timeB) return timeB - timeA;
    if (timeA !== undefined && timeB === undefined) return -1;
    if (timeA === undefined && timeB !== undefined) return 1;
    return indexById.get(a.id)! - indexById.get(b.id)!;
  });
}

function renderItemHtml(
  dashboard: Dashboard,
  manifest: Manifest,
  url: string,
  description: string,
  preview?: PreviewVariant,
): string {
  const blocks: string[] = [];
  if (preview) {
    const previewURL = siteURL(manifest, preview.path);
    const alt = preview.alt ?? dashboard.name;
    blocks.push(
      `<p><img src="${escapeHtml(previewURL)}" alt="${escapeHtml(alt)}" width="${preview.width}" height="${preview.height}" /></p>`,
    );
  }
  blocks.push(`<p>${escapeHtml(description)}</p>`);

  const details = [`Version: ${dashboard.version}`];
  if (dashboard.author) details.push(`Author: ${dashboard.author}`);
  if (dashboard.license && dashboard.license !== "UNLICENSED")
    details.push(`License: ${dashboard.license}`);
  if (dashboard.category) details.push(`Category: ${dashboard.category}`);
  blocks.push(`<p>${details.map(escapeHtml).join(" · ")}</p>`);

  const editorial = dashboardDescription(dashboard, manifest, "en");
  if (editorial) {
    blocks.push(`<p>${escapeHtml(editorial.overview)}</p>`);
    blocks.push(
      `<ul>${editorial.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`,
    );
    blocks.push(`<p><strong>Requirements:</strong> ${escapeHtml(editorial.requirements)}</p>`);
  }

  if (dashboard.docs) {
    const paragraphs = dashboard.docs
      .replaceAll("\r\n", "\n")
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
    for (const paragraph of paragraphs) {
      blocks.push(`<p>${escapeHtml(paragraph).replaceAll("\n", "<br />")}</p>`);
    }
  }

  const links = dashboardLinks(dashboard, manifest);
  const actions: [string, string][] = [
    [url, "View dashboard"],
    [siteURL(manifest, links.download), "Download .bar"],
  ];
  if (isSafeHttpURL(links.repository)) actions.push([links.repository, "Source code"]);
  if (isSafeHttpURL(links.homepage)) actions.push([links.homepage, "Homepage"]);
  blocks.push(
    `<p>${actions
      .map(([href, label]) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`)
      .join(" · ")}</p>`,
  );

  return blocks.join("\n");
}

export function buildRssFeed(manifest: Manifest, ogSizes: OgImageSizes = {}): string {
  const nameCounts = new Map<string, number>();
  for (const { name } of manifest.registry.dashboards) {
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  const ordered = rssDashboards(manifest);
  let latestTimestamp: number | undefined;
  const items: RssFeed.Item<Date, true>[] = ordered.map((dashboard) => {
    const url = siteURL(manifest, dashboardPath(dashboard.id));
    const title =
      (nameCounts.get(dashboard.name) ?? 0) > 1
        ? `${dashboard.name} (${dashboard.id})`
        : dashboard.name;
    const description =
      dashboardSummary(dashboard, manifest, "en") ??
      `${dashboard.name} — a community dashboard for Metrix.Bar.`;
    const timestamp = parseTimestamp(manifest.dashboardPublishedAt[dashboard.id]);
    if (timestamp !== undefined && (latestTimestamp === undefined || timestamp > latestTimestamp)) {
      latestTimestamp = timestamp;
    }
    const preview = dashboardPreviews(dashboard, manifest)[0];
    const ogPath = dashboardOgImagePath(dashboard.id);
    const ogURL = siteURL(manifest, ogPath);
    const ogSize = Object.hasOwn(ogSizes, ogPath) ? ogSizes[ogPath] : undefined;
    const ogLength =
      typeof ogSize === "number" && Number.isInteger(ogSize) && ogSize > 0 ? ogSize : undefined;
    return {
      title,
      link: url,
      guid: { value: url, isPermaLink: true },
      description,
      ...(timestamp !== undefined ? { pubDate: new Date(timestamp) } : {}),
      ...(dashboard.author ? { dc: { creators: [dashboard.author] } } : {}),
      ...(dashboard.category ? { categories: [{ name: dashboard.category }] } : {}),
      ...(ogLength !== undefined
        ? {
            enclosures: [
              {
                url: ogURL,
                length: ogLength,
                type: OG_CONTENT_TYPE,
              },
            ],
          }
        : {}),
      media: {
        contents: [
          {
            url: ogURL,
            ...(ogLength !== undefined ? { fileSize: ogLength } : {}),
            type: OG_CONTENT_TYPE,
            medium: "image",
            width: OG_WIDTH,
            height: OG_HEIGHT,
          },
        ],
      },
      content: { encoded: renderItemHtml(dashboard, manifest, url, description, preview) },
    };
  });

  const xml = generateRssFeed(
    {
      title: manifest.registry.name,
      link: siteURL(manifest, "/"),
      description: RSS_DESCRIPTION,
      language: "en",
      ...(latestTimestamp !== undefined ? { lastBuildDate: new Date(latestTimestamp) } : {}),
      atom: {
        links: [
          {
            href: siteURL(manifest, RSS_PATH),
            rel: "self",
            type: "application/rss+xml",
          },
        ],
      },
      items,
    },
    { strict: true },
  );
  return xml.endsWith("\n") ? xml : `${xml}\n`;
}
