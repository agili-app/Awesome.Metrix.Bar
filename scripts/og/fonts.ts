import { join } from "node:path";
import {
  googleFonts,
  type FetchLike,
  type FontSubset,
  type GoogleFontFamily,
} from "takumi-js/helpers";
import type { Locale } from "../../src/i18n.ts";
import { cachedBinaryFile } from "../binary-cache.ts";
import { sha256 } from "../registry.ts";

export const OG_FONT_FAMILIES = [
  { name: "Inter", weight: [400, 600, 700, 800], generic: "sans-serif" },
  { name: "JetBrains Mono", weight: [500, 700], generic: "monospace" },
  { name: "Noto Sans SC", weight: [400, 600, 700] },
  { name: "Noto Sans TC", weight: [400, 600, 700] },
  { name: "Noto Sans JP", weight: [400, 600, 700] },
  { name: "Noto Sans KR", weight: [400, 600, 700] },
] satisfies GoogleFontFamily[];

const CJK_FALLBACKS: Partial<Record<Locale, string>> = {
  "zh-Hant": '"Noto Sans TC", "Noto Sans SC"',
  ja: '"Noto Sans JP", "Noto Sans SC"',
  ko: '"Noto Sans KR", "Noto Sans SC"',
};

const DEFAULT_CJK_FALLBACK = '"Noto Sans SC", "Noto Sans TC", "Noto Sans JP", "Noto Sans KR"';

export function sansFontStack(locale?: Locale): string {
  return `Inter, ${(locale && CJK_FALLBACKS[locale]) || DEFAULT_CJK_FALLBACK}, sans-serif`;
}

export function monoFontStack(locale?: Locale): string {
  return `"JetBrains Mono", ${(locale && CJK_FALLBACKS[locale]) || DEFAULT_CJK_FALLBACK}, monospace`;
}

function createCachedFontFetch(
  cacheDir: string,
  fetchUpstream: typeof fetch,
  now: number,
): FetchLike {
  return async (url, init) => {
    const { hostname } = new URL(url);
    const immutable = hostname === "fonts.gstatic.com";
    const bytes = (await cachedBinaryFile({
      path: join(cacheDir, `${sha256(url)}.${immutable ? "woff2" : "css"}`),
      now,
      ttlMs: immutable ? Infinity : undefined,
      label: `font asset ${hostname}`,
      required: true,
      fetchBytes: async () => {
        const response = await fetchUpstream(url, init);
        if (!response.ok) throw new Error(`Font fetch failed (${response.status}): ${url}`);
        const body = new Uint8Array(await response.arrayBuffer());
        if (!body.byteLength) throw new Error(`Empty font response: ${url}`);
        return body;
      },
    }))!;
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: { "Content-Type": immutable ? "font/woff2" : "text/css; charset=utf-8" },
    });
  };
}

export function loadOgFonts(
  cacheDir: string,
  fetchUpstream: typeof fetch = fetch,
  now = Date.now(),
): Promise<FontSubset[]> {
  return googleFonts({
    families: OG_FONT_FAMILIES,
    // Keep stylesheet caching solely in our disk cache so TTL refreshes are deterministic.
    cache: new Map(),
    fetch: createCachedFontFetch(cacheDir, fetchUpstream, now),
    timeout: 30_000,
  });
}
