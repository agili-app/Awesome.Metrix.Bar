import { defineHandler } from "void/handler";
import manifest from "../../.generated/manifest.json";
import ogSizes from "../../.generated/og.json";
import { PAGE_CACHE } from "../registry.ts";
import { buildRssFeed, RSS_CONTENT_TYPE } from "../rss.ts";

const xml = buildRssFeed(manifest, ogSizes);

export const GET = defineHandler(
  () =>
    new Response(xml, {
      headers: {
        "Content-Type": RSS_CONTENT_TYPE,
        "Cache-Control": PAGE_CACHE,
        "X-Content-Type-Options": "nosniff",
      },
    }),
);
