import { readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { DashboardPreview, Manifest, PreviewAsset, PreviewVariant } from "../src/registry.ts";
import { cachedBinaryFile } from "./binary-cache.ts";
import type { Source } from "./config.ts";
import { writeAtomic } from "./files.ts";
import { runConcurrently } from "./http.ts";
import { detectPreviewImage } from "./image.ts";

const root = resolve(import.meta.dirname, "..");
const MAX_PREVIEW_BYTES = 5 * 1024 * 1024;

interface PreviewFetchTask {
  key: string;
  baseName: string;
  url: string;
}

interface PreviewFetchResult {
  filename: string;
  bytes: Uint8Array;
  asset: PreviewAsset;
}

async function fetchPreview(url: string, fetchUpstream: typeof fetch): Promise<Uint8Array> {
  const response = await fetchUpstream(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200) throw new Error(`Preview download failed (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_PREVIEW_BYTES) {
    throw new Error(`Invalid preview size (${bytes.byteLength} bytes)`);
  }
  detectPreviewImage(bytes);
  return bytes;
}

function previewKey(
  id: string,
  index: number,
  locale: string | undefined,
  dark: boolean,
): { key: string; baseName: string } {
  const localePart = locale ? `-${locale}` : "";
  const themePart = dark ? "-dark" : "";
  const baseName = `${id}-${index + 1}${localePart}${themePart}`;
  return { key: baseName, baseName };
}

export async function buildPreviews(
  sources: Pick<Source, "id" | "previews">[],
  output = join(root, "public/previews"),
  cacheDir = join(root, ".cache/previews"),
  fetchUpstream: typeof fetch = fetch,
  now = Date.now(),
): Promise<Manifest["dashboardPreviews"]> {
  const tasks: PreviewFetchTask[] = [];
  for (const source of sources) {
    for (const [index, preview] of (source.previews ?? []).entries()) {
      tasks.push({ ...previewKey(source.id, index, undefined, false), url: preview.url });
      if (preview.darkUrl) {
        tasks.push({ ...previewKey(source.id, index, undefined, true), url: preview.darkUrl });
      }
      for (const [locale, variant] of Object.entries(preview.locales ?? {})) {
        if (!variant) continue;
        tasks.push({ ...previewKey(source.id, index, locale, false), url: variant.url });
        if (variant.darkUrl) {
          tasks.push({ ...previewKey(source.id, index, locale, true), url: variant.darkUrl });
        }
      }
    }
  }

  const fetched = new Map<string, PreviewFetchResult>();
  await runConcurrently(tasks, 6, async ({ key, baseName, url }) => {
    const bytes = await cachedBinaryFile({
      path: join(cacheDir, `${Buffer.from(url).toString("base64url")}.img`),
      now,
      fetchBytes: () => fetchPreview(url, fetchUpstream),
      label: url,
      required: false,
    });
    if (!bytes) return;
    try {
      const image = detectPreviewImage(bytes);
      const filename = `${baseName}.${image.extension}`;
      fetched.set(key, {
        filename,
        bytes,
        asset: {
          path: `/previews/${filename}`,
          width: image.width,
          height: image.height,
          contentType: image.contentType,
        },
      });
    } catch (error) {
      console.warn(`Skipping invalid cached preview ${url}.`, error);
    }
  });

  const files = new Map<string, Uint8Array>();
  const previewsByDashboard: Manifest["dashboardPreviews"] = {};
  for (const source of sources) {
    for (const [index, preview] of (source.previews ?? []).entries()) {
      const primary = fetched.get(previewKey(source.id, index, undefined, false).key);
      if (!primary) continue;
      files.set(primary.filename, primary.bytes);

      const dark = fetched.get(previewKey(source.id, index, undefined, true).key);
      if (dark) files.set(dark.filename, dark.bytes);

      const localizedEntries: Record<string, PreviewVariant> = {};
      for (const [locale, variant] of Object.entries(preview.locales ?? {})) {
        if (!variant) continue;
        const localized = fetched.get(previewKey(source.id, index, locale, false).key);
        if (!localized) continue;
        files.set(localized.filename, localized.bytes);
        const localizedDark = fetched.get(previewKey(source.id, index, locale, true).key);
        if (localizedDark) files.set(localizedDark.filename, localizedDark.bytes);
        localizedEntries[locale] = {
          ...localized.asset,
          ...(localizedDark ? { dark: localizedDark.asset } : {}),
          ...(variant.alt ? { alt: variant.alt } : {}),
        };
      }

      const entry: DashboardPreview = {
        ...primary.asset,
        ...(dark ? { dark: dark.asset } : {}),
        ...(preview.alt ? { alt: preview.alt } : {}),
        ...(Object.keys(localizedEntries).length ? { locales: localizedEntries } : {}),
      };
      (previewsByDashboard[source.id] ??= []).push(entry);
    }
  }

  await Promise.all(
    [...files.entries()].map(([filename, bytes]) => writeAtomic(join(output, filename), bytes)),
  );
  const existing = await readdir(output).catch(() => []);
  await Promise.all(
    existing
      .filter((filename) => !files.has(filename))
      .map((filename) => rm(join(output, filename), { force: true })),
  );
  return previewsByDashboard;
}
