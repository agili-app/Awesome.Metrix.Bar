import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import {
  ALL_CATEGORY,
  buildCatalogSearch,
  DEFAULT_SORT,
  isCatalogSort,
  normalizeCategory,
  orderCatalogItems,
  parseCatalogParams,
  type CatalogControlsData,
  type CatalogItemMeta,
  type CatalogSort,
} from "../catalog-controls.ts";
import { CatalogControls } from "../views/catalog-controls.tsx";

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
      typeof candidate.labels?.category !== "string" ||
      typeof candidate.labels?.sort !== "string"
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

function applyCatalogView(
  grid: HTMLElement,
  cards: readonly CatalogCardEntry[],
  data: CatalogControlsData,
  countElement: HTMLElement | null,
  descriptionElement: HTMLElement | null,
  category: string,
  sort: CatalogSort,
) {
  const { ordered, visibleIds } = orderCatalogItems(cards, category, sort);
  for (const entry of ordered) {
    entry.element.hidden = !visibleIds.has(entry.id);
  }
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
    const matchedCategory = data.categories.find((item) => item.value === category);
    if (matchedCategory) countElement.textContent = matchedCategory.countLabel;
  }
  if (descriptionElement) {
    const matchedSort = data.sorts.find((item) => item.value === sort);
    if (matchedSort) descriptionElement.textContent = matchedSort.description;
  }
}

function syncCatalogUrl(category: string, sort: CatalogSort) {
  const nextSearch = buildCatalogSearch(window.location.search, category, sort);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}

function InteractiveCatalogControls({
  data,
  grid,
  cards,
  countElement,
  descriptionElement,
}: {
  data: CatalogControlsData;
  grid: HTMLElement;
  cards: readonly CatalogCardEntry[];
  countElement: HTMLElement | null;
  descriptionElement: HTMLElement | null;
}) {
  const validCategories = useMemo(
    () => new Set(data.categories.map((option) => option.value)),
    [data.categories],
  );
  const initial = useMemo(
    () => parseCatalogParams(window.location.search, validCategories),
    [validCategories],
  );
  const [category, setCategory] = useState(initial.category);
  const [sort, setSort] = useState<CatalogSort>(initial.sort);
  const syncUrlOnChange = useRef(false);

  useEffect(() => {
    applyCatalogView(grid, cards, data, countElement, descriptionElement, category, sort);
    if (syncUrlOnChange.current) {
      syncUrlOnChange.current = false;
      syncCatalogUrl(category, sort);
    }
  }, [grid, cards, data, countElement, descriptionElement, category, sort]);

  useEffect(() => {
    const onPopState = () => {
      syncUrlOnChange.current = false;
      const next = parseCatalogParams(window.location.search, validCategories);
      setCategory(next.category);
      setSort(next.sort);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [validCategories]);

  function handleCategoryChange(nextCategory: string) {
    if (!validCategories.has(nextCategory)) return;
    syncUrlOnChange.current = true;
    setCategory(nextCategory);
  }

  function handleSortChange(nextSort: CatalogSort) {
    if (!isCatalogSort(nextSort)) return;
    syncUrlOnChange.current = true;
    setSort(nextSort);
  }

  return (
    <CatalogControls
      data={data}
      category={category}
      sort={sort}
      onCategoryChange={handleCategoryChange}
      onSortChange={handleSortChange}
    />
  );
}

export function enableCatalogControls(): () => void {
  const section = document.querySelector<HTMLElement>("[data-catalog-section]");
  const container = section?.querySelector<HTMLElement>("[data-catalog-controls]");
  const grid = section?.querySelector<HTMLElement>("[data-catalog-grid]");
  if (!section || !container || !grid) return () => {};
  const data = parseControlsData(container.dataset.catalogControls);
  if (!data) return () => {};

  const cards = readCatalogCards(grid);
  const countElement = section.querySelector<HTMLElement>("[data-catalog-count]");
  const descriptionElement = section.querySelector<HTMLElement>("[data-catalog-sort-description]");
  const initial = parseCatalogParams(
    window.location.search,
    new Set(data.categories.map((option) => option.value)),
  );
  applyCatalogView(
    grid,
    cards,
    data,
    countElement,
    descriptionElement,
    initial.category,
    initial.sort,
  );

  // Use createRoot rather than hydrateRoot so Field/Select generated ids stay scoped to this subtree.
  let root: Root | null = createRoot(container);
  flushSync(() => {
    root?.render(
      <InteractiveCatalogControls
        data={data}
        grid={grid}
        cards={cards}
        countElement={countElement}
        descriptionElement={descriptionElement}
      />,
    );
  });

  const dispose = () => {
    root?.unmount();
    root = null;
    applyCatalogView(
      grid,
      cards,
      data,
      countElement,
      descriptionElement,
      ALL_CATEGORY,
      DEFAULT_SORT,
    );
  };
  import.meta.hot?.accept(() => location.reload());
  import.meta.hot?.dispose(dispose);
  return dispose;
}
