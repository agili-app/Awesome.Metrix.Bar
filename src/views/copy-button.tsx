import { Button } from "@ui-sdk/react/button";
import { css, cx } from "../../styled-system/css";
import { button } from "../../styled-system/recipes";
import { CheckIcon, CopyIcon } from "./icons.tsx";

const copyButtonStyle = cx(
  button({ visual: "outline", size: "sm" }),
  css({
    flexShrink: "0",
    gap: "1.5",
    minHeight: "11",
    px: "3",
    fontSize: "xs",
    "&[data-copied]": {
      borderColor: "border.ink",
      bg: "accent.wash",
    },
  }),
);

const iconSpanStyle = css({
  display: "inline-flex",
  alignItems: "center",
  "&[hidden]": { display: "none" },
});

export function CopyButton({
  value,
  label,
  copiedLabel,
  ariaLabel,
  className,
}: {
  value: string;
  label: string;
  copiedLabel: string;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <Button
      className={cx(copyButtonStyle, className)}
      aria-label={ariaLabel}
      data-copy-value={value}
      data-copy-label={label}
      data-copied-label={copiedLabel}
    >
      <span className={iconSpanStyle} data-copy-icon="copy">
        <CopyIcon size={14} />
      </span>
      <span className={iconSpanStyle} data-copy-icon="copied" hidden>
        <CheckIcon size={14} />
      </span>
      <span data-copy-text="">{label}</span>
    </Button>
  );
}
