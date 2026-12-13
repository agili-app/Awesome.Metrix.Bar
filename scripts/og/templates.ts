import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { image, text, type Node } from "takumi-js/helpers";
import type { Locale } from "../../src/i18n.ts";
import { CatalogCover } from "../../src/views/catalog-cover.ts";
import { monoFontStack, sansFontStack } from "./fonts.ts";
import {
  badge,
  chip,
  COLORS,
  column,
  ogCardFrame,
  previewBackground,
  row,
  STAR_ICON,
} from "./primitives.ts";

const HOME_COVER = new TextEncoder().encode(
  renderToStaticMarkup(
    createElement(CatalogCover, {
      ink: COLORS.ink,
      accent: COLORS.accent,
      background: COLORS.bgMain,
      paper: COLORS.accentWash,
    }),
  ),
);
const CJK_LOCALES = new Set<Locale>(["zh-Hans", "zh-Hant", "ja", "ko"]);
const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

function fitHeadingSize(
  length: number,
  limits: readonly [threshold: number, size: number][],
  fallback: number,
): number {
  return limits.find(([threshold]) => length > threshold)?.[1] ?? fallback;
}

export interface HomeOgCardProps {
  siteName: string;
  host: string;
  locale: Locale;
  eyebrow: string;
  heading: string;
  description: string;
  dashboardCountLabel: string;
}

export function buildHomeOgCard({
  siteName,
  host,
  locale,
  eyebrow,
  heading,
  description,
  dashboardCountLabel,
}: HomeOgCardProps): Node {
  const isCjk = CJK_LOCALES.has(locale);
  const mono = monoFontStack(locale);
  const headingSize = locale === "ja" ? 40 : isCjk ? 48 : 44;
  const wordBreak = locale === "ko" ? "keep-all" : "normal";

  return ogCardFrame({
    siteName,
    lang: locale,
    fontFamily: sansFontStack(locale),
    headerRight: badge(dashboardCountLabel, mono),
    body: row(
      [
        column(
          [
            text(eyebrow, {
              fontFamily: mono,
              fontSize: 18,
              fontWeight: 700,
              color: COLORS.fgMuted,
              letterSpacing: isCjk ? "0.04em" : "0.09em",
              textTransform: isCjk ? "none" : "uppercase",
            }),
            text(heading, {
              fontSize: headingSize,
              textWrap: locale === "ja" ? "wrap" : "balance",
              wordBreak,
              fontWeight: 800,
              lineHeight: isCjk ? 1.2 : 1.1,
              color: COLORS.headline,
              letterSpacing: isCjk ? "0" : "-0.03em",
            }),
            text(description, {
              fontSize: 22,
              textWrap: "balance",
              wordBreak,
              lineHeight: 1.48,
              color: COLORS.fgMuted,
            }),
          ],
          { gap: 14, flex: 1 },
        ),
        image({ src: HOME_COVER, style: { width: 420, height: 224, flexShrink: 0 } }),
      ],
      { gap: 36 },
    ),
    footerLeft: text(host, {
      fontFamily: mono,
      fontSize: 19,
      fontWeight: 700,
      color: COLORS.ink,
    }),
    footerRight: text("macOS · Windows · Linux", {
      fontFamily: mono,
      fontSize: 16,
      fontWeight: 500,
      color: COLORS.fgSubtle,
    }),
  });
}

export interface DashboardOgCardProps {
  siteName: string;
  host: string;
  name: string;
  description: string;
  version: string;
  category?: string;
  author?: string;
  license?: string;
  stars?: number | null;
  iconBytes?: Uint8Array;
  avatarBytes?: Uint8Array;
  previewBytes?: Uint8Array;
}

export function buildDashboardOgCard({
  siteName,
  host,
  name,
  description,
  version,
  category,
  author,
  license,
  stars,
  iconBytes,
  avatarBytes,
  previewBytes,
}: DashboardOgCardProps): Node {
  const hasPreview = Boolean(previewBytes);
  const hasCjkName = CJK_CHAR_RE.test(name);
  const mono = monoFontStack();
  const titleSize = hasPreview
    ? fitHeadingSize(
        name.length,
        [
          [18, 42],
          [12, 46],
        ],
        54,
      )
    : fitHeadingSize(
        name.length,
        [
          [22, 44],
          [14, 50],
        ],
        56,
      );

  const metaItems: Node[] = [];
  if (author) {
    metaItems.push(
      chip(
        [
          ...(avatarBytes
            ? [
                image({
                  src: avatarBytes,
                  style: { width: 28, height: 28, borderRadius: 999, objectFit: "cover" },
                }),
              ]
            : []),
          text(author, { fontSize: 17, fontWeight: 600, color: COLORS.fg }),
        ],
        {
          gap: 10,
          padding: avatarBytes ? "5px 12px 5px 6px" : "6px 12px",
        },
      ),
    );
  }
  metaItems.push(
    chip(
      [text(`v${version}`, { fontFamily: mono, fontSize: 16, fontWeight: 700, color: COLORS.fg })],
      {
        backgroundColor: COLORS.bgMuted,
      },
    ),
  );
  if (stars != null) {
    metaItems.push(
      chip(
        [
          image({ src: STAR_ICON, style: { width: 17, height: 17 } }),
          text(stars.toLocaleString("en-US"), {
            fontFamily: mono,
            fontSize: 16,
            fontWeight: 700,
            color: COLORS.fg,
          }),
        ],
        { gap: 7 },
      ),
    );
  }
  if (!hasPreview && license && license !== "UNLICENSED") {
    metaItems.push(
      chip(
        [text(license, { fontFamily: mono, fontSize: 15, fontWeight: 500, color: COLORS.fgMuted })],
        { backgroundColor: COLORS.bgSubtle },
      ),
    );
  }

  const hostLabel = text(host, {
    fontFamily: mono,
    fontSize: 17,
    fontWeight: 700,
    color: COLORS.ink,
  });

  return ogCardFrame({
    siteName,
    fontFamily: sansFontStack(),
    background: previewBytes ? previewBackground(previewBytes) : undefined,
    headerRight: !hasPreview && category ? badge(category, mono, { uppercase: true }) : undefined,
    body: column(
      [
        ...(hasPreview && category
          ? [badge(category, mono, { uppercase: true, compact: true })]
          : []),
        row(
          [
            ...(iconBytes
              ? [
                  row(
                    [
                      image({
                        src: iconBytes,
                        style: { width: 40, height: 40, objectFit: "contain" },
                      }),
                    ],
                    {
                      justifyContent: "center",
                      width: 64,
                      height: 64,
                      padding: 10,
                      backgroundColor: COLORS.surface,
                      border: `2px solid ${COLORS.border}`,
                      flexShrink: 0,
                    },
                  ),
                ]
              : []),
            text(name, {
              fontSize: titleSize,
              fontWeight: 800,
              lineHeight: hasCjkName ? 1.18 : 1.08,
              color: COLORS.headline,
              letterSpacing: hasCjkName ? "0" : "-0.03em",
              lineClamp: 2,
              overflow: "hidden",
            }),
          ],
          { gap: 18 },
        ),
        text(description, {
          fontSize: 22,
          lineHeight: 1.5,
          color: COLORS.fgMuted,
          lineClamp: 3,
          overflow: "hidden",
        }),
      ],
      { gap: 16, maxWidth: hasPreview ? 520 : 940 },
    ),
    footerLeft: row(metaItems, { gap: 12 }),
    footerRight: hasPreview
      ? chip([hostLabel], { padding: "5px 12px", backgroundColor: "rgba(255, 255, 255, 0.94)" })
      : hostLabel,
  });
}
