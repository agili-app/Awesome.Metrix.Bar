import { css, cx } from "../../styled-system/css";
import { badge, button } from "../../styled-system/recipes";

export const backdropStyle = css({
  position: "fixed",
  inset: "0",
  backdropFilter: "blur(4px)",
  transition: "opacity 150ms ease",
  "&[data-starting-style], &[data-ending-style]": { opacity: "0" },
});

export const contentStyle = css({
  position: "fixed",
  insetInline: "0",
  top: { base: "4", sm: "12vh" },
  bottom: "auto",
  mx: "auto",
  my: "0",
  w: "min(40rem, calc(100vw - 1.5rem))",
  maxH: "min(36rem, calc(100dvh - 2rem))",
  layerStyle: "card",
  p: "0",
  gap: "0",
  color: "fg",
  fontSize: "sm",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
  transition: "opacity 150ms ease, transform 170ms cubic-bezier(0.22, 1, 0.36, 1)",
  "&[data-starting-style], &[data-ending-style]": {
    opacity: "0",
    transform: "scale(0.97) translateY(-6px)",
  },
  "&[data-ending-style]": {
    pointerEvents: "none",
  },
});

export const commandStyle = css({
  display: "flex",
  flexDirection: "column",
  width: "full",
  minHeight: "0",
  flex: "1",
  borderWidth: "0",
  rounded: "0",
  bg: "transparent",
});

export const inputRowStyle = css({
  display: "flex",
  alignItems: "center",
  gap: "2.5",
  px: "4",
  minHeight: "13",
  borderBottomWidth: "thin",
  borderColor: "border",
  flexShrink: "0",
});

export const inputIconStyle = css({
  display: "inline-flex",
  alignItems: "center",
  color: "fg.subtle",
  flexShrink: "0",
});

export const inputStyle = css({
  flex: "1",
  minWidth: "0",
  height: "12",
  px: "0",
  borderWidth: "0",
  borderBottomWidth: "0",
  bg: "transparent",
  color: "fg",
  fontSize: "md",
  outline: "none",
  "&::-webkit-search-cancel-button": { display: "none" },
  "&::placeholder": { color: "fg.subtle" },
});

export const clearButtonStyle = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "7",
  height: "7",
  p: "0",
  borderWidth: "0",
  rounded: "control",
  bg: "transparent",
  color: "fg.muted",
  cursor: "pointer",
  flexShrink: "0",
  _hover: { bg: "bg.muted", color: "fg" },
});

export const closeButtonStyle = cx(
  button({ visual: "outline", size: "sm" }),
  css({
    minHeight: "7",
    px: "2",
    py: "0.5",
    fontFamily: "mono",
    fontSize: "2xs",
    color: "fg.muted",
    flexShrink: "0",
  }),
);

export const listStyle = css({
  maxH: "min(26rem, calc(100dvh - 10rem))",
  overflowY: "auto",
  overscrollBehavior: "contain",
  p: "2",
});

export const emptyStyle = css({
  "&:empty": { display: "none" },
  "&:not(:empty)": {
    py: "10",
    px: "4",
    textAlign: "center",
    color: "fg.muted",
    fontSize: "sm",
  },
});

export const itemStyle = css({
  display: "flex",
  alignItems: "center",
  gap: "3",
  px: "3",
  py: "2",
  rounded: "control",
  color: "fg",
  textDecoration: "none",
  cursor: "pointer",
  minWidth: "0",
  "&[data-highlighted]": {
    bg: "accent.subtle",
    outline: "1px solid token(colors.accent)",
    outlineOffset: "-1px",
    "& [data-command-enter]": { opacity: "1" },
  },
});

export const itemIconStyle = css({
  width: "8",
  height: "8",
  flexShrink: "0",
  objectFit: "contain",
  bg: "white",
  p: "1",
  borderWidth: "thin",
  borderColor: "border",
  rounded: "control",
});

export const itemFallbackIconStyle = css({
  width: "8",
  height: "8",
  flexShrink: "0",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  bg: "bg.muted",
  color: "fg.muted",
  borderWidth: "thin",
  borderColor: "border",
  rounded: "control",
  fontFamily: "mono",
  fontSize: "xs",
  fontWeight: "semibold",
});

export const itemBodyStyle = css({
  flex: "1",
  minWidth: "0",
  display: "grid",
  gap: "0.5",
});

export const itemHeaderStyle = css({
  display: "flex",
  alignItems: "center",
  gap: "2",
  minWidth: "0",
});

export const itemTitleStyle = css({
  fontWeight: "semibold",
  fontSize: "sm",
  color: "fg",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

export const itemBadgeStyle = badge();

export const itemSummaryStyle = css({
  fontSize: "xs",
  color: "fg.muted",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

export const itemActionHintStyle = css({
  fontFamily: "mono",
  fontSize: "xs",
  color: "fg.subtle",
  flexShrink: "0",
  opacity: "0",
  transitionProperty: "opacity",
  transitionDuration: "fast",
});

export const catalogActionStyle = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "3",
  px: "3",
  py: "2",
  rounded: "control",
  color: "fg",
  fontSize: "sm",
  fontWeight: "medium",
  textDecoration: "none",
  cursor: "pointer",
  "&[data-highlighted]": {
    bg: "accent.subtle",
    outline: "1px solid token(colors.accent)",
    outlineOffset: "-1px",
  },
});
