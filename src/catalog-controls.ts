export const ALL_CATEGORY = "all";
export const DEFAULT_CATEGORY = "other";
export const DEFAULT_SORT = "weighted";
export const CATALOG_SORTS = ["weighted", "stars-desc", "stars-asc"] as const;

export type CatalogSort = (typeof CATALOG_SORTS)[number];

export interface CatalogCategoryOption {
  value: string;
  label: string;
  count: number;
  countLabel: string;
}

export interface CatalogSortOption {
  value: CatalogSort;
  label: string;
  description: string;
}

export interface CatalogControlsData {
  categories: CatalogCategoryOption[];
  sorts: CatalogSortOption[];
  labels: {
    category: string;
    sort: string;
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
  return value === "weighted" || value === "stars-desc" || value === "stars-asc";
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareCatalogItems(
  a: CatalogItemMeta,
  b: CatalogItemMeta,
  sort: CatalogSort,
): number {
  if (sort === "weighted") return a.defaultOrder - b.defaultOrder || compareIds(a.id, b.id);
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
): { ordered: T[]; visibleIds: Set<string> } {
  const ordered = items.toSorted((a, b) => compareCatalogItems(a, b, sort));
  const visibleIds = new Set<string>();
  for (const item of ordered) {
    if (category === ALL_CATEGORY || item.category === category) {
      visibleIds.add(item.id);
    }
  }
  return { ordered, visibleIds };
}

export function parseCatalogParams(
  search: string,
  validCategories: ReadonlySet<string>,
): { category: string; sort: CatalogSort } {
  const params = new URLSearchParams(search);
  const rawCategory = params.get("category");
  const category = rawCategory && validCategories.has(rawCategory) ? rawCategory : ALL_CATEGORY;
  const rawSort = params.get("sort");
  const sort = isCatalogSort(rawSort) ? rawSort : DEFAULT_SORT;
  return { category, sort };
}

export function buildCatalogSearch(
  currentSearch: string,
  category: string,
  sort: CatalogSort,
): string {
  const params = new URLSearchParams(currentSearch);
  if (category === ALL_CATEGORY) {
    params.delete("category");
  } else {
    params.set("category", category);
  }
  if (sort === DEFAULT_SORT) {
    params.delete("sort");
  } else {
    params.set("sort", sort);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
