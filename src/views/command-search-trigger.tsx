import { Button } from "@ui-sdk/react/button";
import { css } from "../../styled-system/css";
import type { CommandSearchData } from "../command-search.ts";
import { SearchIcon } from "./icons.tsx";

const triggerStyle = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "2",
  minHeight: "8",
  px: { base: "1", sm: "2.5" },
  py: "1",
  rounded: "control",
  borderWidth: { base: "0", sm: "thin" },
  borderColor: "border",
  bg: "bg.surface",
  color: "fg.muted",
  fontSize: "xs",
  fontWeight: "medium",
  cursor: "pointer",
  whiteSpace: "nowrap",
  transitionProperty: "background-color, border-color, color",
  transitionDuration: "fast",
  _hover: { bg: "bg.muted", color: "fg", borderColor: "border.ink" },
});

const labelStyle = css({
  display: { base: "none", lg: "inline" },
});

const kbdStyle = css({
  display: { base: "none", lg: "inline-flex" },
  alignItems: "center",
  px: "1.5",
  py: "0.5",
  rounded: "control",
  borderWidth: { base: "0", sm: "thin" },
  borderColor: "border",
  bg: "bg.subtle",
  color: "fg.subtle",
  fontFamily: "mono",
  fontSize: "2xs",
  lineHeight: "1.2",
});

export function CommandSearchTrigger({ data }: { data: CommandSearchData }) {
  return (
    <Button
      className={triggerStyle}
      aria-label={data.labels.trigger}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      data-command-search={JSON.stringify(data)}
    >
      <SearchIcon size={15} />
      <span className={labelStyle}>{data.labels.trigger}</span>
      <kbd aria-hidden="true" className={kbdStyle} data-command-search-kbd="">
        ⌘K
      </kbd>
    </Button>
  );
}
