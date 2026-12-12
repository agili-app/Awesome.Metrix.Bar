import { defineSemanticTokens } from "@pandacss/dev";

// Light and dark values live here only; components never branch on `_dark`.
export const semanticTokens = defineSemanticTokens({
  colors: {
    bg: {
      DEFAULT: { value: { base: "{colors.white}", _dark: "{colors.ink}" } },
      subtle: { value: { base: "{colors.neutral.50}", _dark: "{colors.neutral.900}" } },
      muted: {
        DEFAULT: { value: { base: "{colors.paper}", _dark: "{colors.neutral.800}" } },
        hover: { value: { base: "{colors.neutral.200}", _dark: "{colors.neutral.700}" } },
      },
      surface: { value: { base: "{colors.white}", _dark: "{colors.neutral.900}" } },
      inverted: { value: { base: "{colors.ink}", _dark: "{colors.neutral.100}" } },
      overlay: { value: { base: "{colors.blackAlpha.700}", _dark: "{colors.blackAlpha.800}" } },
    },
    fg: {
      DEFAULT: { value: { base: "{colors.ink}", _dark: "{colors.neutral.50}" } },
      muted: { value: { base: "{colors.neutral.600}", _dark: "{colors.neutral.300}" } },
      subtle: { value: { base: "{colors.neutral.600}", _dark: "{colors.neutral.400}" } },
      inverted: { value: { base: "{colors.white}", _dark: "{colors.ink}" } },
      headline: { value: "{colors.fg}" },
      onAccent: { value: { base: "{colors.white}", _dark: "{colors.ink}" } },
    },
    accent: {
      DEFAULT: { value: { base: "{colors.vermilion}", _dark: "{colors.coral}" } },
      emphasis: { value: { base: "{colors.red.800}", _dark: "{colors.red.300}" } },
      subtle: { value: { base: "{colors.red.100}", _dark: "{colors.red.950}" } },
      wash: { value: { base: "{colors.red.50}", _dark: "rgba(255, 112, 98, 0.12)" } },
    },
    link: {
      DEFAULT: { value: { base: "{colors.blue.600}", _dark: "{colors.blue.400}" } },
      emphasized: { value: { base: "{colors.blue.700}", _dark: "{colors.blue.300}" } },
    },
    border: {
      DEFAULT: { value: { base: "{colors.neutral.200}", _dark: "{colors.neutral.700}" } },
      muted: { value: { base: "{colors.paper}", _dark: "{colors.neutral.800}" } },
      ink: { value: "{colors.fg}" },
      control: { value: { base: "{colors.neutral.500}", _dark: "{colors.neutral.400}" } },
    },
    danger: { value: { base: "{colors.red.700}", _dark: "{colors.red.300}" } },
    focusRing: { value: "{colors.accent}" },
  },
});
