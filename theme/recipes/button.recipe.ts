import { defineRecipe } from "@pandacss/dev";

export const buttonRecipe = defineRecipe({
  className: "button",
  description: "Flat actions with a single primary fill and outlined alternatives.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2",
    height: "auto",
    fontWeight: "semibold",
    lineHeight: "1.2",
    textAlign: "center",
    textDecoration: "none",
    whiteSpace: "normal",
    borderWidth: "thin",
    borderRadius: "control",
    boxShadow: "none",
    cursor: "pointer",
    transitionProperty: "background-color, color, border-color",
    transitionDuration: "fast",
    _disabled: { opacity: "0.5", cursor: "not-allowed", boxShadow: "none" },
    "&[data-pending]": { cursor: "wait" },
  },
  variants: {
    visual: {
      main: {
        bg: "accent",
        color: "fg.onAccent",
        borderColor: "transparent",
        _hover: { bg: "accent.emphasis" },
      },
      secondary: {
        bg: "bg.surface",
        color: "fg",
        borderColor: "border.ink",
        _hover: { bg: "bg.inverted", color: "fg.inverted" },
      },
      outline: {
        bg: "transparent",
        color: "fg",
        borderColor: "border.control",
        _hover: { bg: "bg.muted", borderColor: "border.ink" },
      },
    },
    size: {
      sm: { minHeight: "9", px: "3.5", fontSize: "sm" },
      md: { minHeight: "12", px: "6", fontSize: "md", letterSpacing: "tight" },
      icon: { minWidth: "10", minHeight: "10", px: "2.5", fontSize: "md" },
    },
  },
  defaultVariants: { visual: "main", size: "md" },
});
