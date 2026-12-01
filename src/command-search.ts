export interface CommandSearchData {
  locale: string;
  homeHref: string;
  dashboardHrefPrefix: string;
  labels: {
    trigger: string;
    title: string;
    placeholder: string;
    empty: string;
    dashboards: string;
    clear: string;
    close: string;
    filterCatalogTemplate: string;
  };
}

export function commandDashboardHref(prefix: string, id: string): string {
  return `${prefix}${encodeURIComponent(id)}`;
}

export function commandCatalogFilterHref(homeHref: string, query: string): string {
  const trimmed = query.trim();
  const base = homeHref === "/" ? "/" : homeHref.replace(/\/$/, "");
  return trimmed ? `${base}?q=${encodeURIComponent(trimmed)}#dashboards` : `${base}#dashboards`;
}
