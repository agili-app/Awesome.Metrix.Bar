import { defineSlotRecipe } from "@pandacss/dev";

export const cardRecipe = defineSlotRecipe({
  className: "card",
  description: "Catalog image and caption with aligned actions.",
  slots: ["root", "header", "title", "meta", "body", "footer"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      minWidth: "0",
      "&[hidden]": { display: "none" },
    },
    header: {
      containerType: "inline-size",
      display: "flex",
      alignItems: "center",
      gap: "2",
    },
    title: {
      textStyle: "title",
      fontSize: "clamp(1rem, 5.6cqi, 1.25rem)",
      "& a": { textDecoration: "none", _hover: { textDecoration: "underline" } },
    },
    meta: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "2",
      rowGap: "1",
      mt: "1",
      fontSize: "xs",
      color: "fg.muted",
    },
    body: { fontSize: "sm", lineHeight: "1.6", color: "fg.muted", whiteSpace: "pre-line" },
    footer: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "3",
      mt: "auto",
      pt: "3",
      borderTopWidth: "thin",
      borderColor: "border",
      fontSize: "sm",
      "& a": { whiteSpace: "nowrap" },
    },
  },
});
