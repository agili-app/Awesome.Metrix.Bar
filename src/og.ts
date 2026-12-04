import { baseLocale, type Locale } from "./i18n.ts";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_CONTENT_TYPE = "image/png";

export type OgImageSizes = Readonly<Record<string, number>>;

export function homeOgImagePath(locale: Locale = baseLocale): string {
  return locale === baseLocale ? "/og/home.png" : `/og/home-${locale}.png`;
}

export function dashboardOgImagePath(id: string): string {
  return `/og/dashboards/${encodeURIComponent(id)}.png`;
}
