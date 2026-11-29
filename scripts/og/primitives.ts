import { container, image, text, type Declarations, type Node } from "takumi-js/helpers";

// Light palette resolved from theme/tokens.ts and theme/semantic-tokens.ts (DESIGN.md).
export const COLORS = {
  bgMain: "#fde047",
  accent: "#facc15",
  accentWash: "#fef9c3",
  ink: "#111111",
  headline: "#000000",
  surface: "#ffffff",
  bgSubtle: "#fafafa",
  bgMuted: "#f5f5f5",
  fg: "#171717",
  fgMuted: "#525252",
  fgSubtle: "#737373",
  border: "#e5e5e5",
} as const;

export const STAR_ICON = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"><path fill="#facc15" stroke="#ca8a04" stroke-width="1.5" stroke-linejoin="round" d="m12 2.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z"/></svg>',
);

const PREVIEW_SCRIM = [
  "linear-gradient(0deg, rgba(255, 255, 255, 0.96) 0%, rgba(255, 255, 255, 0.88) 17%, rgba(255, 255, 255, 0) 36%)",
  "linear-gradient(90deg, #ffffff 0%, #ffffff 52%, rgba(255, 255, 255, 0.95) 59%, rgba(255, 255, 255, 0.42) 76%, rgba(255, 255, 255, 0.12) 100%)",
].join(", ");

export function row(children: Node[], style?: Declarations): Node {
  return container({ style: { display: "flex", alignItems: "center", ...style }, children });
}

export function column(children: Node[], style?: Declarations): Node {
  return container({ style: { display: "flex", flexDirection: "column", ...style }, children });
}

export function badge(
  label: string,
  fontFamily: string,
  { uppercase = false, compact = false }: { uppercase?: boolean; compact?: boolean } = {},
): Node {
  return row(
    [
      text(label, {
        fontFamily,
        fontSize: compact ? 14 : 16,
        fontWeight: 700,
        color: COLORS.ink,
        letterSpacing: uppercase ? "0.06em" : "0",
        textTransform: uppercase ? "uppercase" : "none",
      }),
    ],
    {
      alignSelf: "flex-start",
      padding: compact ? "5px 12px" : "7px 15px",
      backgroundColor: COLORS.accentWash,
      border: `2px solid ${COLORS.ink}`,
      borderRadius: 8,
      flexShrink: 0,
    },
  );
}

export function chip(children: Node[], style?: Declarations): Node {
  return row(children, {
    padding: "6px 12px",
    backgroundColor: COLORS.surface,
    border: `1px solid ${COLORS.border}`,
    borderRadius: 8,
    ...style,
  });
}

export function previewBackground(src: Uint8Array): Node[] {
  return [
    image({
      src,
      style: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        width: "52%",
        height: "100%",
        objectFit: "cover",
        objectPosition: "top center",
        opacity: 0.92,
      },
    }),
    container({
      style: { position: "absolute", inset: 0, backgroundImage: PREVIEW_SCRIM },
    }),
  ];
}

export function ogCardFrame({
  siteName,
  fontFamily,
  lang,
  background = [],
  headerRight,
  body,
  footerLeft,
  footerRight,
}: {
  siteName: string;
  fontFamily: string;
  lang?: string;
  background?: Node[];
  headerRight?: Node;
  body: Node;
  footerLeft: Node;
  footerRight: Node;
}): Node {
  const brand = row(
    [
      container({
        style: {
          width: 20,
          height: 20,
          backgroundColor: COLORS.accent,
          border: `3px solid ${COLORS.ink}`,
          borderRadius: 5,
          flexShrink: 0,
        },
      }),
      text(siteName, {
        fontSize: 23,
        fontWeight: 700,
        color: COLORS.ink,
        letterSpacing: "-0.02em",
      }),
    ],
    { gap: 12 },
  );

  const foreground = column(
    [
      row(headerRight ? [brand, headerRight] : [brand], {
        justifyContent: "space-between",
        gap: 20,
      }),
      body,
      row([footerLeft, footerRight], {
        justifyContent: "space-between",
        gap: 20,
        paddingTop: 20,
        borderTop: `1px solid ${COLORS.border}`,
      }),
    ],
    {
      position: "relative",
      justifyContent: "space-between",
      width: "100%",
      height: "100%",
      padding: "44px 52px",
    },
  );

  return container({
    lang,
    style: {
      display: "flex",
      width: "100%",
      height: "100%",
      padding: "40px 44px",
      backgroundColor: COLORS.bgMain,
      fontFamily,
    },
    children: [
      container({
        style: {
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          backgroundColor: COLORS.surface,
          border: `3px solid ${COLORS.ink}`,
          borderRadius: 16,
          boxShadow: `10px 10px 0px ${COLORS.ink}`,
          overflow: "hidden",
        },
        children: [...background, foreground],
      }),
    ],
  });
}
