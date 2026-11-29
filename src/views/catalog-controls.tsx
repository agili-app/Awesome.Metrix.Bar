import { Field, FieldLabel } from "@ui-sdk/react/field";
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
import { css } from "../../styled-system/css";
import {
  ALL_CATEGORY,
  DEFAULT_SORT,
  isCatalogSort,
  type CatalogControlsData,
  type CatalogSort,
} from "../catalog-controls.ts";

const toolbarStyle = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: { base: "stretch", md: "flex-start" },
  justifyContent: "space-between",
  gap: "4",
});

const categoryGroupStyle = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "2",
  paddingInlineStart: "0",
  minWidth: "0",
  flex: "1 1 24rem",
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
  minHeight: "9",
  px: "3",
  py: "1.5",
  rounded: "md",
  bg: "bg.surface",
  color: "fg",
  fontSize: "xs",
  fontWeight: "medium",
  flex: { base: "1", sm: "0 0 auto" },
  width: { base: "full", sm: "auto" },
  minWidth: { sm: "56" },
});

export function CatalogControls({
  data,
  category = ALL_CATEGORY,
  sort = DEFAULT_SORT,
  onCategoryChange,
  onSortChange,
}: {
  data: CatalogControlsData;
  category?: string;
  sort?: CatalogSort;
  onCategoryChange?: (category: string) => void;
  onSortChange?: (sort: CatalogSort) => void;
}) {
  const sortItems = useMemo(
    () => data.sorts.map(({ value, label }) => ({ value, label })),
    [data.sorts],
  );

  return (
    <div className={toolbarStyle}>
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
          return (
            <Toggle key={option.value} value={option.value} className={categoryToggleStyle}>
              <span>{option.label}</span>
              <span aria-hidden="true" className={isPressed ? countPressedStyle : countIdleStyle}>
                {option.count}
              </span>
            </Toggle>
          );
        })}
      </ToggleGroup>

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
            {data.sorts.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
                <SelectItemIndicator />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}
