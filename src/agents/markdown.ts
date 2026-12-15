import {
  dashboardDescription,
  dashboardLinks,
  dashboardPreviews,
  dashboardSummary,
  sortedDashboards,
} from "../catalog.ts";
import { baseLocale, dashboardPath, localePath, resolveLocalePath, type Locale } from "../i18n.ts";
import { registryLink } from "../metrix.ts";
import * as m from "../paraglide/messages.js";
import { siteURL, type Dashboard, type Manifest } from "../registry.ts";

export function escapeMarkdown(value: string): string {
  return value.replaceAll(/([\\`*_[\]<>])/g, "\\$1");
}

function fencedText(value: string): string {
  const runs = value.match(/`+/g) ?? [];
  const fence = "`".repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
  return `${fence}text\n${value}\n${fence}`;
}

export function dashboardMarkdown(
  dashboard: Dashboard,
  manifest: Manifest,
  locale: Locale = baseLocale,
): string {
  const links = dashboardLinks(dashboard, manifest);
  const previews = dashboardPreviews(dashboard, manifest, locale);
  const editorial = dashboardDescription(dashboard, manifest, locale);
  const summary = dashboardSummary(dashboard, manifest, locale);
  return [
    `# ${escapeMarkdown(dashboard.name)}`,
    summary && escapeMarkdown(summary),
    `- ID: ${dashboard.id}\n- Version: ${dashboard.version}\n- SHA-256: ${dashboard.sha256}`,
    ...(["category", "author", "license"] as const).map(
      (key) => dashboard[key] && `- ${key}: ${escapeMarkdown(dashboard[key])}`,
    ),
    ...(previews.length
      ? [
          `## ${m.previews_heading({}, { locale })}`,
          previews
            .map((preview, index) => {
              const alt =
                preview.alt ??
                m.preview_alt({ name: dashboard.name, index: index + 1 }, { locale });
              return `![${escapeMarkdown(alt)}](${siteURL(manifest, preview.path)})`;
            })
            .join("\n"),
        ]
      : []),
    `[${m.install_in_app({}, { locale })}](${links.install})`,
    `[${m.download_bar({}, { locale })}](${siteURL(manifest, links.download)})`,
    ...(editorial
      ? [
          `## ${m.overview_heading({}, { locale })}`,
          escapeMarkdown(editorial.overview),
          editorial.highlights.map((item) => `- ${escapeMarkdown(item)}`).join("\n"),
          `**${escapeMarkdown(m.requirements_label({}, { locale }))}**: ${escapeMarkdown(editorial.requirements)}`,
        ]
      : []),
    ...(dashboard.docs
      ? [`## ${m.setup_heading({}, { locale })}`, fencedText(dashboard.docs)]
      : []),
    links.repository && `[GitHub](${links.repository})`,
    links.homepage && `[Homepage](${links.homepage})`,
    `[${m.dashboards({}, { locale })}](${siteURL(manifest, localePath("/", locale))})`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function dashboardList(manifest: Manifest, locale: Locale = baseLocale): string {
  return sortedDashboards(manifest)
    .map(
      (dashboard) =>
        `- [${escapeMarkdown(dashboard.name)}](${siteURL(manifest, dashboardPath(dashboard.id, locale))}): ${escapeMarkdown(dashboardSummary(dashboard, manifest, locale) ?? dashboard.id)}`,
    )
    .join("\n");
}

export function catalogMarkdown(manifest: Manifest, locale: Locale = baseLocale): string {
  return [
    `# ${escapeMarkdown(manifest.registry.name)}`,
    m.hero_description({}, { locale }),
    `[${m.add_registry({}, { locale })}](${registryLink(manifest.registryURL)})`,
    `${m.registry_url_label({}, { locale })}: ${manifest.registryURL}`,
    `## ${m.catalog_heading({}, { locale })}`,
    dashboardList(manifest, locale),
  ].join("\n\n");
}

export function markdownFilePath(path: string): string {
  return path === "/" ? "/index.md" : `${path}.md`;
}

export function markdownPage(manifest: Manifest, path: string): string | undefined {
  const resolved = resolveLocalePath(path);
  if (!resolved) return undefined;
  if (resolved.path === "/") return `${catalogMarkdown(manifest, resolved.locale)}\n`;
  if (!resolved.path.startsWith("/dashboards/")) return undefined;
  const id = resolved.path.slice("/dashboards/".length);
  if (!id || id.includes("/")) return undefined;
  const dashboard = manifest.registry.dashboards.find(
    (entry) => encodeURIComponent(entry.id) === id,
  );
  if (dashboard) return `${dashboardMarkdown(dashboard, manifest, resolved.locale)}\n`;
}
