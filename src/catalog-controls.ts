export const ALL_CATEGORY = "all";
export const DEFAULT_CATEGORY = "other";
export const DEFAULT_SORT = "weighted";
export const SEARCH_SORT = "relevance";
export const CATALOG_SORTS = ["relevance", "weighted", "stars-desc", "stars-asc"] as const;
export const CATALOG_SEARCH_EVENT = "awesome-metrix:catalog-search";

export type CatalogSort = (typeof CATALOG_SORTS)[number];

export interface CatalogCategoryOption {
  value: string;
  label: string;
  count: number;
}

export interface CatalogSortOption {
  value: CatalogSort;
  label: string;
}

export interface DashboardCountTemplates {
  one: string;
  other: string;
}

export interface CatalogControlsData {
  locale: string;
  countTemplates: DashboardCountTemplates;
  categories: CatalogCategoryOption[];
  sorts: CatalogSortOption[];
  labels: {
    category: string;
    sort: string;
    search: string;
    searchPlaceholder: string;
    searchClear: string;
    searchEmpty: string;
    searchReset: string;
  };
}

export interface CatalogItemMeta {
  id: string;
  category: string;
  stars: number | null;
  defaultOrder: number;
}

export function normalizeCategory(category: string | undefined): string {
  const value = category?.trim();
  return value || DEFAULT_CATEGORY;
}

export function isCatalogSort(value: string | null | undefined): value is CatalogSort {
  return (
    value === "relevance" || value === "weighted" || value === "stars-desc" || value === "stars-asc"
  );
}

export function formatDashboardCount(
  count: number,
  locale: string,
  templates: DashboardCountTemplates,
): string {
  let rule: Intl.LDMLPluralRule = count === 1 ? "one" : "other";
  try {
    rule = new Intl.PluralRules(locale).select(count);
  } catch {
    // Fallback to simple singular/plural if locale is invalid.
  }
  const template = rule === "one" ? templates.one : templates.other;
  return template.replace("{count}", String(count));
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareCatalogItems(
  a: CatalogItemMeta,
  b: CatalogItemMeta,
  sort: CatalogSort,
  relevanceRanks?: ReadonlyMap<string, number>,
): number {
  if (sort === "relevance" && relevanceRanks) {
    const rankA = relevanceRanks.get(a.id);
    const rankB = relevanceRanks.get(b.id);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.defaultOrder - b.defaultOrder || compareIds(a.id, b.id);
  }
  if (sort === "weighted" || sort === "relevance") {
    return a.defaultOrder - b.defaultOrder || compareIds(a.id, b.id);
  }
  if (a.stars === null && b.stars === null) return compareIds(a.id, b.id);
  if (a.stars === null) return 1;
  if (b.stars === null) return -1;
  const diff = sort === "stars-desc" ? b.stars - a.stars : a.stars - b.stars;
  return diff || compareIds(a.id, b.id);
}

export function orderCatalogItems<T extends CatalogItemMeta>(
  items: readonly T[],
  category: string,
  sort: CatalogSort,
  relevanceRanks?: ReadonlyMap<string, number>,
): { ordered: T[]; visibleIds: Set<string>; categoryCounts: Map<string, number> } {
  const ordered = items.toSorted((a, b) => compareCatalogItems(a, b, sort, relevanceRanks));
  const visibleIds = new Set<string>();
  const categoryCounts = new Map<string, number>();
  let totalMatches = 0;

  for (const item of ordered) {
    if (relevanceRanks && !relevanceRanks.has(item.id)) continue;
    totalMatches++;
    categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    if (category === ALL_CATEGORY || item.category === category) {
      visibleIds.add(item.id);
    }
  }
  categoryCounts.set(ALL_CATEGORY, totalMatches);
  return { ordered, visibleIds, categoryCounts };
}

export function parseCatalogParams(
  search: string,
  validCategories: ReadonlySet<string>,
): { query: string; category: string; sort: CatalogSort } {
  const params = new URLSearchParams(search);
  const query = params.get("q")?.trim() ?? "";
  const rawCategory = params.get("category");
  const category = rawCategory && validCategories.has(rawCategory) ? rawCategory : ALL_CATEGORY;
  const rawSort = params.get("sort");
  const sort = query
    ? isCatalogSort(rawSort)
      ? rawSort
      : SEARCH_SORT
    : isCatalogSort(rawSort) && rawSort !== SEARCH_SORT
      ? rawSort
      : DEFAULT_SORT;
  return { query, category, sort };
}

export function buildCatalogSearch(
  currentSearch: string,
  query: string,
  category: string,
  sort: CatalogSort,
): string {
  const params = new URLSearchParams(currentSearch);
  const trimmedQuery = query.trim();
  if (trimmedQuery) {
    params.set("q", trimmedQuery);
  } else {
    params.delete("q");
  }
  if (category === ALL_CATEGORY) {
    params.delete("category");
  } else {
    params.set("category", category);
  }
  const implicitSort = trimmedQuery ? SEARCH_SORT : DEFAULT_SORT;
  if (sort === implicitSort || (!trimmedQuery && sort === SEARCH_SORT)) {
    params.delete("sort");
  } else {
    params.set("sort", sort);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}
