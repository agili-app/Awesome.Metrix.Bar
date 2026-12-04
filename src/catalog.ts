import { normalizeCategory, DEFAULT_CATEGORY } from "./catalog-controls.ts";
import type { Locale } from "./i18n.ts";
import { installLink } from "./metrix.ts";
import type { Dashboard, DashboardDescription, Manifest, PreviewVariant } from "./registry.ts";

export function dashboardDescription(
  dashboard: Pick<Dashboard, "id">,
  manifest: Pick<Manifest, "dashboardDescriptions">,
  locale: Locale = "en",
): DashboardDescription | undefined {
  const localized = manifest.dashboardDescriptions?.[dashboard.id];
  return localized?.[locale] ?? localized?.en;
}

export function dashboardSummary(
  dashboard: Pick<Dashboard, "id" | "description">,
  manifest: Pick<Manifest, "dashboardDescriptions">,
  locale: Locale = "en",
): string | undefined {
  return dashboardDescription(dashboard, manifest, locale)?.summary ?? dashboard.description;
}

export function dashboardPreviews(
  dashboard: Dashboard,
  manifest: Manifest,
  locale?: Locale,
): PreviewVariant[] {
  const previews = manifest.dashboardPreviews[dashboard.id] ?? [];
  if (!locale) return previews;
  return previews.map((preview) => {
    const localized = preview.locales?.[locale];
    if (!localized) return preview;
    return localized.alt || !preview.alt ? localized : { ...localized, alt: preview.alt };
  });
}

export function dashboardLinks(dashboard: Dashboard, manifest: Manifest) {
  const name = manifest.dashboardRepositories[dashboard.id];
  const repository = name ? `https://github.com/${name}` : undefined;
  return {
    repository,
    homepage: dashboard.homepage === repository ? undefined : dashboard.homepage,
    download: new URL(dashboard.file, manifest.registryURL).pathname,
    install: installLink(dashboard.id, manifest.registryURL),
  };
}

export function dashboardIcon(icon: string | undefined, manifest: Manifest): string | undefined {
  if (!icon) return;
  if (icon.startsWith("data:image/")) return icon;
  if (!URL.canParse(icon)) return;
  const url = new URL(icon);
  if (
    url.origin === new URL(manifest.registryURL).origin &&
    manifest.assets[url.pathname]?.contentType.startsWith("image/")
  )
    return url.pathname;
}

export function rankDashboards(
  dashboards: readonly Dashboard[],
  dashboardRepositories: Record<string, string>,
  projectStars: Record<string, number | null>,
): Dashboard[] {
  const counts = new Map<string, number>();
  for (const { id } of dashboards) {
    const repository = dashboardRepositories[id];
    counts.set(repository, (counts.get(repository) ?? 0) + 1);
  }
  function weight({ id }: Dashboard): number {
    const repository = dashboardRepositories[id];
    const stars = projectStars[repository];
    return stars == null ? -1 : stars / counts.get(repository)!;
  }
  return dashboards.toSorted(
    (a, b) => weight(b) - weight(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function sortedDashboards(manifest: Manifest): Dashboard[] {
  return rankDashboards(
    manifest.registry.dashboards,
    manifest.dashboardRepositories,
    manifest.projectStars,
  );
}

export function catalogCategories(
  dashboards: readonly Dashboard[],
): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const dashboard of dashboards) {
    const category = normalizeCategory(dashboard.category);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .toSorted((a, b) => {
      if (a.value === DEFAULT_CATEGORY && b.value !== DEFAULT_CATEGORY) return 1;
      if (b.value === DEFAULT_CATEGORY && a.value !== DEFAULT_CATEGORY) return -1;
      return b.count - a.count || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0);
    });
}
