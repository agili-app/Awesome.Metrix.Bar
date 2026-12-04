import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import {
  ALL_CATEGORY,
  buildCatalogSearch,
  CATALOG_SEARCH_EVENT,
  DEFAULT_SORT,
  formatDashboardCount,
  isCatalogSort,
  normalizeCategory,
  orderCatalogItems,
  parseCatalogParams,
  SEARCH_SORT,
  type CatalogControlsData,
  type CatalogItemMeta,
  type CatalogSort,
} from "../catalog-controls.ts";
import type { SearchDocument, SearchEngine } from "../search.ts";
import { CatalogControls } from "../views/catalog-controls.tsx";
import { getSearchEngine } from "./search-engine.ts";

interface CatalogCardEntry extends CatalogItemMeta {
  element: HTMLElement;
}

function parseControlsData(raw: string | undefined): CatalogControlsData | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !Array.isArray((parsed as CatalogControlsData).categories) ||
      !Array.isArray((parsed as CatalogControlsData).sorts)
    ) {
      return undefined;
    }
    const candidate = parsed as CatalogControlsData;
    if (
      typeof candidate.locale !== "string" ||
      typeof candidate.countTemplates?.one !== "string" ||
      typeof candidate.countTemplates?.other !== "string" ||
      typeof candidate.labels?.category !== "string" ||
      typeof candidate.labels?.sort !== "string" ||
      typeof candidate.labels?.search !== "string"
    ) {
      return undefined;
    }
    return candidate;
  } catch {
    return undefined;
  }
}

function parseStars(raw: string | undefined): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function readCatalogCards(grid: HTMLElement): CatalogCardEntry[] {
  return [...grid.querySelectorAll<HTMLElement>(":scope > .dashboard-card")].map(
    (element, index) => {
      const parsedOrder = Number.parseInt(element.dataset.defaultOrder ?? String(index), 10);
      return {
        element,
        id: element.dataset.dashboardId ?? "",
        category: normalizeCategory(element.dataset.category),
        stars: parseStars(element.dataset.stars),
        defaultOrder: Number.isNaN(parsedOrder) ? index : parsedOrder,
      };
    },
  );
}

function computeRelevanceRanks(
  engine: SearchEngine,
  query: string,
  locale?: string,
): Map<string, number> | undefined {
  const trimmed = query.trim();
  if (!trimmed) return undefined;
  const hits = engine.search(trimmed, locale);
  return new Map(hits.map((hit, index) => [hit.document.id, index]));
}

function applyCatalogView(
  grid: HTMLElement,
  cards: readonly CatalogCardEntry[],
  data: CatalogControlsData,
  countElement: HTMLElement | null,
  category: string,
  sort: CatalogSort,
  relevanceRanks?: ReadonlyMap<string, number>,
): { visibleCount: number; categoryCounts: Map<string, number> } {
  const { ordered, visibleIds, categoryCounts } = orderCatalogItems(
    cards,
    category,
    sort,
    relevanceRanks,
  );
  for (const entry of ordered) {
    entry.element.hidden = !visibleIds.has(entry.id);
  }
  grid.hidden = visibleIds.size === 0;
  let needsReorder = false;
  for (let index = 0; index < ordered.length; index++) {
    if (grid.children[index] !== ordered[index]!.element) {
      needsReorder = true;
      break;
    }
  }
  if (needsReorder) {
    grid.append(...ordered.map((entry) => entry.element));
  }
  if (countElement) {
    countElement.textContent = formatDashboardCount(
      visibleIds.size,
      data.locale,
      data.countTemplates,
    );
  }
  return { visibleCount: visibleIds.size, categoryCounts };
}

function syncCatalogUrl(query: string, category: string, sort: CatalogSort) {
  const nextSearch = buildCatalogSearch(window.location.search, query, category, sort);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}

function InteractiveCatalogControls({
  section,
  data,
  grid,
  cards,
  countElement,
  engine,
}: {
  section: HTMLElement;
  data: CatalogControlsData;
  grid: HTMLElement;
  cards: readonly CatalogCardEntry[];
  countElement: HTMLElement | null;
  engine: SearchEngine;
}) {
  const validCategories = useMemo(
    () => new Set(data.categories.map((option) => option.value)),
    [data.categories],
  );
  const initial = useMemo(
    () => parseCatalogParams(window.location.search, validCategories),
    [validCategories],
  );
  const [query, setQuery] = useState(initial.query);
  const [category, setCategory] = useState(initial.category);
  const [sort, setSort] = useState<CatalogSort>(initial.sort);
  const preferredSort = useRef<CatalogSort>(
    initial.sort === SEARCH_SORT ? DEFAULT_SORT : initial.sort,
  );
  const syncUrlOnChange = useRef(false);

  const relevanceRanks = useMemo(
    () => computeRelevanceRanks(engine, query, data.locale),
    [engine, query, data.locale],
  );
  const computed = useMemo(
    () => orderCatalogItems(cards, category, sort, relevanceRanks),
    [cards, category, sort, relevanceRanks],
  );

  useEffect(() => {
    applyCatalogView(grid, cards, data, countElement, category, sort, relevanceRanks);
    if (syncUrlOnChange.current) {
      syncUrlOnChange.current = false;
      syncCatalogUrl(query, category, sort);
    }
  }, [grid, cards, data, countElement, query, category, sort, relevanceRanks]);

  useEffect(() => {
    const onPopState = () => {
      syncUrlOnChange.current = false;
      const next = parseCatalogParams(window.location.search, validCategories);
      setQuery(next.query);
      setCategory(next.category);
      setSort(next.sort);
      if (next.sort !== SEARCH_SORT) preferredSort.current = next.sort;
    };
    const onCatalogSearch = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string }>).detail;
      const nextQuery = typeof detail?.query === "string" ? detail.query.trim() : "";
      syncUrlOnChange.current = true;
      setQuery(nextQuery);
      setCategory(ALL_CATEGORY);
      setSort(nextQuery ? SEARCH_SORT : preferredSort.current);
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener(CATALOG_SEARCH_EVENT, onCatalogSearch);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener(CATALOG_SEARCH_EVENT, onCatalogSearch);
    };
  }, [section, validCategories]);

  function handleQueryChange(nextQuery: string) {
    const wasActive = query.trim().length > 0;
    const isActive = nextQuery.trim().length > 0;
    syncUrlOnChange.current = true;
    setQuery(nextQuery);
    if (!wasActive && isActive) {
      setSort(SEARCH_SORT);
    } else if (wasActive && !isActive && sort === SEARCH_SORT) {
      setSort(preferredSort.current);
    }
  }

  function handleCategoryChange(nextCategory: string) {
    if (!validCategories.has(nextCategory)) return;
    syncUrlOnChange.current = true;
    setCategory(nextCategory);
  }

  function handleSortChange(nextSort: CatalogSort) {
    if (!isCatalogSort(nextSort)) return;
    if (nextSort !== SEARCH_SORT) preferredSort.current = nextSort;
    syncUrlOnChange.current = true;
    setSort(nextSort);
  }

  function handleReset() {
    syncUrlOnChange.current = true;
    setQuery("");
    setCategory(ALL_CATEGORY);
    setSort(preferredSort.current);
  }

  return (
    <CatalogControls
      data={data}
      query={query}
      category={category}
      sort={sort}
      categoryCounts={computed.categoryCounts}
      visibleCount={computed.visibleIds.size}
      onQueryChange={handleQueryChange}
      onCategoryChange={handleCategoryChange}
      onSortChange={handleSortChange}
      onReset={handleReset}
    />
  );
}

export function enableCatalogControls(options?: {
  documents?: readonly SearchDocument[];
}): () => void {
  const section = document.querySelector<HTMLElement>("[data-catalog-section]");
  const container = section?.querySelector<HTMLElement>("[data-catalog-controls]");
  const grid = section?.querySelector<HTMLElement>("[data-catalog-grid]");
  if (!section || !container || !grid) return () => {};
  const data = parseControlsData(container.dataset.catalogControls);
  if (!data) return () => {};

  const cards = readCatalogCards(grid);
  const countElement = section.querySelector<HTMLElement>("[data-catalog-count]");
  const engine = getSearchEngine(options?.documents);
  const initial = parseCatalogParams(
    window.location.search,
    new Set(data.categories.map((option) => option.value)),
  );
  applyCatalogView(
    grid,
    cards,
    data,
    countElement,
    initial.category,
    initial.sort,
    computeRelevanceRanks(engine, initial.query, data.locale),
  );

  // Use createRoot rather than hydrateRoot so Field/Select generated ids stay scoped to this subtree.
  let root: Root | null = createRoot(container);
  flushSync(() => {
    root?.render(
      <InteractiveCatalogControls
        section={section}
        data={data}
        grid={grid}
        cards={cards}
        countElement={countElement}
        engine={engine}
      />,
    );
  });

  const dispose = () => {
    root?.unmount();
    root = null;
    applyCatalogView(grid, cards, data, countElement, ALL_CATEGORY, DEFAULT_SORT);
  };
  import.meta.hot?.accept(() => location.reload());
  import.meta.hot?.dispose(dispose);
  return dispose;
}
