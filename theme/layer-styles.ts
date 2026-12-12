import { defineLayerStyles } from "@pandacss/dev";

export const layerStyles = defineLayerStyles({
  placard: {
    value: {
      borderTopWidth: "thick",
      borderColor: "border.ink",
    },
  },
  card: {
    value: {
      backgroundColor: "bg.surface",
      borderWidth: "thin",
      borderColor: "border",
      borderRadius: "control",
    },
  },
});
