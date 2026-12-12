import { defineTextStyles } from "@pandacss/dev";

// Negative tracking crushes CJK glyphs, so `_cjk` resets it to normal.
export const textStyles = defineTextStyles({
  eyebrow: {
    value: {
      fontFamily: "sans",
      fontSize: "xs",
      fontWeight: "bold",
      lineHeight: "1.35",
      letterSpacing: "0.08em",
      textTransform: "uppercase",
    },
  },
  display: {
    value: {
      fontSize: "clamp(2rem, 4.55vw, 4rem)",
      fontWeight: "extrabold",
      lineHeight: "1.04",
      letterSpacing: "-0.045em",
      _cjk: { letterSpacing: "normal", lineHeight: "1.16", wordBreak: "keep-all" },
      textWrap: "balance",
    },
  },
  lead: {
    value: {
      fontSize: { base: "md", md: "lg" },
      fontWeight: "normal",
      lineHeight: "1.5",
      textWrap: "balance",
    },
  },
  heading: {
    value: {
      fontSize: { base: "1.625rem", lg: "1.875rem" },
      fontWeight: "bold",
      lineHeight: "1.2",
      textWrap: "balance",
      letterSpacing: { base: "-0.035em", _cjk: "normal" },
    },
  },
  title: {
    value: {
      fontSize: "xl",
      fontWeight: "bold",
      lineHeight: "1.3",
      textWrap: "balance",
      letterSpacing: { base: "-0.035em", _cjk: "normal" },
    },
  },
});
