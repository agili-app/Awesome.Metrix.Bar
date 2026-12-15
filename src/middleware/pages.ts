import type { Manifest as ViteManifest } from "vite-plus";
import { defineMiddleware } from "void/handler";
import manifest from "../../.generated/manifest.json";
import { AGENT_HEADERS } from "../agents/http.ts";
import { isPagePath } from "../prefetch.ts";
import { ASSET_CACHE, INDEX_PATH, MEDIA_CACHE, PAGE_CACHE } from "../registry.ts";
import { RSS_CONTENT_TYPE } from "../rss.ts";

type PageContext = Parameters<Parameters<typeof defineMiddleware>[0]>[0];

let clientEntryPromise: Promise<string | undefined> | undefined;

async function resolveClientEntry(context: PageContext): Promise<string | undefined> {
  if (import.meta.env.DEV) return "/src/client/app.ts";
  if (!clientEntryPromise) {
    clientEntryPromise = context.env.ASSETS.fetch(
      new Request(new URL("/.vite/manifest.json", context.req.url)),
    )
      .then(async (response) => {
        if (!response.ok) return undefined;
        const build = await response.json<ViteManifest>();
        const file = build["src/client/app.ts"]?.file;
        return file ? `/${file}` : undefined;
      })
      .catch(() => undefined)
      .then((script) => {
        if (!script) clientEntryPromise = undefined;
        return script;
      });
  }
  return clientEntryPromise;
}

const agentDocContentTypes: Record<string, string> = {
  "/llms.txt": "text/plain; charset=utf-8",
  "/llms-full.txt": "text/plain; charset=utf-8",
  "/openapi.json": "application/vnd.oai.openapi+json; charset=utf-8",
  "/.well-known/agent-skills/index.json": "application/json; charset=utf-8",
  "/.well-known/api-catalog":
    'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"; charset=utf-8',
  "/.well-known/ai-catalog.json": "application/json; charset=utf-8",
};

function isStaticDevAssetPath(path: string): boolean {
  return (
    path === INDEX_PATH ||
    path.startsWith("/dashboards/files/") ||
    path.startsWith("/dashboards/icons/") ||
    path.startsWith("/avatars/") ||
    path.startsWith("/previews/") ||
    path.startsWith("/og/") ||
    path === "/robots.txt" ||
    path === "/rss.xml" ||
    path === "/sitemap.xml" ||
    path in agentDocContentTypes ||
    path.endsWith(".md")
  );
}

function applyHeadersTo(headers: Headers, path: string, status: number): void {
  if (status >= 400) {
    headers.set("Cache-Control", "no-store");
    headers.set("X-Robots-Tag", "noindex");
    return;
  }
  headers.set("X-Content-Type-Options", "nosniff");
  if (path.startsWith("/avatars/") || path.startsWith("/previews/") || path.startsWith("/og/")) {
    headers.set("Cache-Control", MEDIA_CACHE);
    return;
  }
  if (path.startsWith("/assets/")) {
    headers.set("Cache-Control", ASSET_CACHE);
    return;
  }
  if (path.startsWith("/dashboards/files/")) {
    headers.set("Content-Type", "application/octet-stream");
    headers.set("Cache-Control", ASSET_CACHE);
    headers.set("X-Robots-Tag", "noindex");
    return;
  }
  if (path.startsWith("/dashboards/icons/")) {
    const icon = manifest.assets[path as keyof typeof manifest.assets];
    if (icon) headers.set("Content-Type", icon.contentType);
    headers.set("Cache-Control", ASSET_CACHE);
    return;
  }
  if (path === INDEX_PATH) {
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", PAGE_CACHE);
    headers.set("X-Robots-Tag", "noindex");
    return;
  }
  if (path === "/robots.txt") {
    headers.set("Content-Type", "text/plain; charset=utf-8");
    headers.set("Cache-Control", PAGE_CACHE);
    return;
  }
  if (path === "/rss.xml") {
    headers.set("Content-Type", RSS_CONTENT_TYPE);
    headers.set("Cache-Control", PAGE_CACHE);
    return;
  }
  if (path === "/sitemap.xml") {
    headers.set("Content-Type", "application/xml; charset=utf-8");
    headers.set("Cache-Control", PAGE_CACHE);
    return;
  }
  const agentType = agentDocContentTypes[path];
  if (agentType || path.endsWith(".md")) {
    headers.set("Content-Type", agentType ?? "text/markdown; charset=utf-8");
    headers.set("Cache-Control", PAGE_CACHE);
    headers.set("Access-Control-Allow-Origin", "*");
    for (const [name, value] of Object.entries(AGENT_HEADERS)) headers.set(name, value);
    return;
  }
  if (headers.get("Content-Type")?.startsWith("text/html")) {
    headers.set("Cache-Control", PAGE_CACHE);
    for (const [name, value] of Object.entries(AGENT_HEADERS)) headers.set(name, value);
  }
}

export default defineMiddleware(async (context, next) => {
  const path = context.req.path;
  if (import.meta.env.DEV) {
    if (context.req.method !== "GET" && context.req.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          Allow: "GET, HEAD",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex",
        },
      });
    }
    // Serve generated static public/ files directly in dev before dynamic page routes match them.
    if (isStaticDevAssetPath(path)) {
      const response = await context.env.ASSETS.fetch(
        new Request(context.req.url, { method: context.req.method }),
      );
      const headers = new Headers(response.headers);
      applyHeadersTo(headers, path, response.status);
      if (path === INDEX_PATH && response.status === 200 && !headers.has("ETag")) {
        headers.set("ETag", manifest.indexETag);
      }
      return new Response(context.req.method === "HEAD" ? null : response.body, {
        status: response.status,
        headers,
      });
    }
  }
  if (isPagePath(path)) {
    const script = await resolveClientEntry(context);
    if (script) {
      context.set("headDefaults", { script: [{ type: "module", src: script }] });
    }
  }
  await next();
  if (import.meta.env.DEV) {
    const headers = new Headers(context.res.headers);
    applyHeadersTo(headers, path, context.res.status);
    context.res = new Response(context.req.method === "HEAD" ? null : context.res.body, {
      status: context.res.status,
      statusText: context.res.statusText,
      headers,
    });
  }
});
