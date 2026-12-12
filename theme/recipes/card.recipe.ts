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
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: "2",
    },
    title: {
      textStyle: "title",
      "& a": { textDecoration: "none", _hover: { textDecoration: "underline" } },
    },
    meta: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "1.5",
      mt: "1",
      fontSize: "xs",
      color: "fg.muted",
    },
    body: { fontSize: "sm", lineHeight: "1.6", color: "fg.muted", whiteSpace: "pre-line" },
    footer: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "4",
      mt: "auto",
      pt: "3",
      borderTopWidth: "thin",
      borderColor: "border",
      fontSize: "sm",
    },
  },
});
