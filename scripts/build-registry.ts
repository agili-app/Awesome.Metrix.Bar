import { readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { rankDashboards } from "../src/catalog.ts";
import { INDEX_PATH } from "../src/registry.ts";
import type { Asset, Manifest, Registry } from "../src/registry.ts";
import { buildSearchDocuments } from "../src/search.ts";
import { completeEntry, sha256, sourceURL, validateRegistry } from "./registry.ts";
import { validateSources } from "./config.ts";
import { cacheDir, download } from "./download.ts";
import { parseBar } from "./parse-bar.ts";
import { pruneDirectory, writeAtomic } from "./files.ts";
import { buildPreviews } from "./build-previews.ts";
import { buildStars } from "./build-stars.ts";
import { loadDashboardDescriptions } from "./descriptions.ts";

const root = resolve(import.meta.dirname, "..");

export async function buildRegistry(
  input: unknown,
  generated = join(root, ".generated"),
  previewsDir = generated === join(root, ".generated")
    ? join(root, "public/previews")
    : join(generated, "previews"),
  descriptionsDir = generated === join(root, ".generated")
    ? join(root, "registry/descriptions")
    : undefined,
  downloadsDir = join(cacheDir, "downloads"),
  pruneDownloads = generated === join(root, ".generated"),
): Promise<Manifest> {
  const config = validateSources(input);
  const [builder, schema] = await Promise.all([
    download(config.tools.builder, "mjs", downloadsDir),
    download(config.tools.schema, "json", downloadsDir),
  ]);
  const parsedSchema = JSON.parse(schema.bytes.toString()) as object;
  const resources: Record<string, Asset> = {};
  const activeDownloads = new Set<string>([basename(builder.path), basename(schema.path)]);
  const dashboards = await Promise.all(
    config.dashboards.map(async (source) => {
      const { release } = source;
      const { bytes } = await download(
        { url: sourceURL(source, release), sha256: release.sha256 },
        "bar",
        downloadsDir,
      );
      activeDownloads.add(`${release.sha256}.bar`);
      const entry = completeEntry(
        await parseBar(builder.path, bytes, source.path, source.id),
        source,
        release,
      );
      resources[`/dashboards/${entry.file}`] = {
        url: sourceURL(source, release),
        sha256: entry.sha256,
        contentType: "application/octet-stream",
      };
      if (entry.icon && /^(?:https?:|\/\/)/i.test(entry.icon)) {
        const icon = release.icon;
        if (!icon || icon.url !== entry.icon) {
          throw new Error(
            `Remote icon needs a pinned release.icon (url, sha256, contentType): ${source.id}`,
          );
        }
        await download(icon, "icon", downloadsDir);
        activeDownloads.add(`${icon.sha256}.icon`);
        const path = `/dashboards/icons/${icon.sha256}`;
        resources[path] = icon;
        entry.icon = new URL(path, config.registry.origin).href;
      }
      return entry;
    }),
  );
  const dashboardRepositories = Object.fromEntries(
    config.dashboards.map(({ id, repository }) => [id, repository]),
  );
  const dashboardPublishedAt = Object.fromEntries(
    config.dashboards
      .map(({ id, addedAt }) => [id, new Date(Date.parse(addedAt)).toISOString()] as const)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const isDefaultBuild = generated === join(root, ".generated");
  const previewsCacheDir = isDefaultBuild
    ? join(cacheDir, "previews")
    : join(generated, "previews-cache");
  const starsCacheDir = isDefaultBuild
    ? join(cacheDir, "projects")
    : join(generated, "projects-cache");
  const [dashboardPreviews, projectStars, dashboardDescriptions] = await Promise.all([
    buildPreviews(config.dashboards, previewsDir, previewsCacheDir),
    buildStars(
      config.dashboards.map(({ repository }) => repository),
      starsCacheDir,
    ),
    descriptionsDir ? loadDashboardDescriptions(config.dashboards, descriptionsDir) : {},
  ]);
  const registry: Registry = {
    $schema: config.tools.schema.url,
    schema_version: 1,
    id: config.registry.id,
    name: config.registry.name,
    dashboards: rankDashboards(dashboards, dashboardRepositories, projectStars),
  };
  validateRegistry(registry, parsedSchema);
  const index = `${JSON.stringify(registry, null, 2)}\n`;
  const manifest: Manifest = {
    registryURL: new URL(INDEX_PATH, config.registry.origin).href,
    registry,
    indexETag: `"${sha256(index)}"`,
    assets: Object.fromEntries(Object.entries(resources).sort(([a], [b]) => a.localeCompare(b))),
    dashboardRepositories,
    dashboardPreviews,
    dashboardDescriptions,
    dashboardPublishedAt,
    dashboardUpdatedAt: Object.fromEntries(
      config.dashboards.map(({ id, addedAt, updatedAt }) => [
        id,
        new Date(updatedAt ?? addedAt).toISOString(),
      ]),
    ),
    projectStars,
  };
  await Promise.all([
    writeAtomic(join(generated, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`),
    writeAtomic(
      join(generated, "search.json"),
      `${JSON.stringify(buildSearchDocuments(manifest))}\n`,
    ),
    pruneDownloads ? pruneDirectory(downloadsDir, activeDownloads) : Promise.resolve(),
  ]);
  return manifest;
}

if (import.meta.main) {
  const config: unknown = JSON.parse(await readFile(join(root, "registry/sources.json"), "utf8"));
  const manifest = await buildRegistry(config);
  const previewCount = Object.values(manifest.dashboardPreviews).reduce(
    (sum, items) => sum + items.length,
    0,
  );
  console.log(
    `Built ${manifest.registry.dashboards.length} dashboards, ${Object.keys(manifest.assets).length} immutable resource routes, and ${previewCount} preview images.`,
  );
}
