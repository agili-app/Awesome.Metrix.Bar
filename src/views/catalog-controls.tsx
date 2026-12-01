import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { useMemo } from "react";
import { css, cx } from "../../styled-system/css";
import { visuallyHidden } from "../../styled-system/patterns";
import { button } from "../../styled-system/recipes";
import {
  ALL_CATEGORY,
  DEFAULT_SORT,
  isCatalogSort,
  SEARCH_SORT,
  type CatalogControlsData,
  type CatalogSort,
} from "../catalog-controls.ts";
import { CloseIcon, SearchIcon } from "./icons.tsx";

const rootStyle = css({
  display: "grid",
  gap: "4",
});

const topRowStyle = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
});

const searchFieldStyle = css({
  position: "relative",
  flex: "1 1 18rem",
  minWidth: "0",
});

const searchBoxStyle = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  width: "full",
});

const searchIconStyle = css({
  position: "absolute",
  insetInlineStart: "3",
  display: "inline-flex",
  alignItems: "center",
  color: "fg.subtle",
  pointerEvents: "none",
});

const searchInputStyle = css({
  width: "full",
  minWidth: "0",
  height: "auto",
  minHeight: "10",
  paddingInlineStart: "9",
  paddingInlineEnd: "9",
  py: "2",
  rounded: "md",
  borderWidth: "thin",
  borderColor: "border",
  bg: "bg.surface",
  color: "fg",
  fontSize: "sm",
  "&::-webkit-search-cancel-button": { display: "none" },
  "&::placeholder": { color: "fg.subtle" },
});

const clearButtonStyle = css({
  position: "absolute",
  insetInlineEnd: "1.5",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "7",
  height: "7",
  p: "0",
  borderWidth: "0",
  rounded: "sm",
  bg: "transparent",
  color: "fg.muted",
  cursor: "pointer",
  _hover: { bg: "bg.muted", color: "fg" },
});

const categoryGroupStyle = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "2",
  paddingInlineStart: "0",
  minWidth: "0",
});

const categoryToggleStyle = css({
  marginInlineStart: "0",
  height: "auto",
  minHeight: "9",
  px: "3",
  py: "1.5",
  gap: "2",
  rounded: "md",
  borderWidth: "thin",
  bg: "bg.surface",
  color: "fg",
  fontFamily: "mono",
  fontSize: "xs",
  fontWeight: "medium",
  lineHeight: "1.4",
  _hover: { bg: "bg.muted" },
  "&[data-empty]:not([data-pressed])": { opacity: "0.55" },
  "&[data-pressed], &[data-pressed]:hover": {
    bg: "accent",
    color: "fg.onAccent",
    borderColor: "border.ink",
    fontWeight: "semibold",
  },
});

const countIdleStyle = css({
  fontVariantNumeric: "tabular-nums",
  color: "fg.muted",
});

const countPressedStyle = css({
  fontVariantNumeric: "tabular-nums",
  color: "fg.onAccent",
  opacity: "0.8",
});

const sortFieldStyle = css({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: "2.5",
  flexShrink: "0",
  width: { base: "full", sm: "auto" },
});

const sortLabelStyle = css({
  textStyle: "eyebrow",
  color: "fg.muted",
  whiteSpace: "nowrap",
  flexShrink: "0",
});

const sortTriggerStyle = css({
  height: "auto",
  minHeight: "10",
  px: "3",
  py: "2",
  rounded: "md",
  bg: "bg.surface",
  color: "fg",
  fontSize: "xs",
  fontWeight: "medium",
  flex: { base: "1", sm: "0 0 auto" },
  width: { base: "full", sm: "auto" },
  minWidth: { sm: "56" },
});

const emptyStateStyle = css({
  layerStyle: "card",
  p: { base: "8", md: "10" },
  mt: "2",
  display: "grid",
  justifyItems: "center",
  gap: "4",
  textAlign: "center",
  color: "fg.muted",
});

export function CatalogControls({
  data,
  query = "",
  category = ALL_CATEGORY,
  sort = DEFAULT_SORT,
  categoryCounts,
  visibleCount,
  onQueryChange,
  onCategoryChange,
  onSortChange,
  onReset,
}: {
  data: CatalogControlsData;
  query?: string;
  category?: string;
  sort?: CatalogSort;
  categoryCounts?: ReadonlyMap<string, number>;
  visibleCount?: number;
  onQueryChange?: (query: string) => void;
  onCategoryChange?: (category: string) => void;
  onSortChange?: (sort: CatalogSort) => void;
  onReset?: () => void;
}) {
  const hasQuery = query.trim().length > 0;
  const visibleSorts = useMemo(
    () => data.sorts.filter((option) => hasQuery || option.value !== SEARCH_SORT),
    [data.sorts, hasQuery],
  );
  const sortItems = useMemo(
    () => visibleSorts.map(({ value, label }) => ({ value, label })),
    [visibleSorts],
  );

  return (
    <div className={rootStyle}>
      <div className={topRowStyle}>
        <Field name="catalog-search" className={searchFieldStyle}>
          <FieldLabel className={visuallyHidden()}>{data.labels.search}</FieldLabel>
          <InputGroup aria-label={data.labels.search} className={searchBoxStyle}>
            <span className={searchIconStyle}>
              <SearchIcon size={16} />
            </span>
            <Input
              type="search"
              aria-label={data.labels.search}
              value={query}
              placeholder={data.labels.searchPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className={searchInputStyle}
              onValueChange={(next) => onQueryChange?.(next)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  onQueryChange?.("");
                }
              }}
            />
            <InputClear aria-label={data.labels.searchClear} className={clearButtonStyle}>
              <CloseIcon size={14} />
            </InputClear>
          </InputGroup>
        </Field>

        <Field className={sortFieldStyle}>
          <FieldLabel className={sortLabelStyle}>{data.labels.sort}</FieldLabel>
          <Select
            items={sortItems}
            value={sort}
            onValueChange={(next) => {
              if (isCatalogSort(next)) onSortChange?.(next);
            }}
          >
            <SelectTrigger className={sortTriggerStyle}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {visibleSorts.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                  <SelectItemIndicator />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <ToggleGroup
        aria-label={data.labels.category}
        value={[category]}
        deselectable={false}
        onValueChange={([next]) => {
          if (next) onCategoryChange?.(next);
        }}
        className={categoryGroupStyle}
      >
        {data.categories.map((option) => {
          const isPressed = option.value === category;
          const count = categoryCounts ? (categoryCounts.get(option.value) ?? 0) : option.count;
          return (
            <Toggle
              key={option.value}
              value={option.value}
              data-empty={count === 0 ? "" : undefined}
              className={categoryToggleStyle}
            >
              <span>{option.label}</span>
              <span aria-hidden="true" className={isPressed ? countPressedStyle : countIdleStyle}>
                {count}
              </span>
            </Toggle>
          );
        })}
      </ToggleGroup>

      {visibleCount === 0 && (
        <div role="status" className={emptyStateStyle} data-catalog-empty="">
          <p>{data.labels.searchEmpty}</p>
          {onReset && (
            <Button className={cx(button({ visual: "outline", size: "sm" }))} onClick={onReset}>
              {data.labels.searchReset}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
