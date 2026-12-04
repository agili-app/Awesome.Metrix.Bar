import { existsSync } from "node:fs";
import { readdir, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { render, type RenderOptions } from "takumi-js";
import type { Node } from "takumi-js/helpers";
import { avatarPath } from "../src/authors.ts";
import { dashboardIcon, dashboardPreviews, dashboardSummary } from "../src/catalog.ts";
import { locales } from "../src/i18n.ts";
import { dashboardOgImagePath, homeOgImagePath, OG_HEIGHT, OG_WIDTH } from "../src/og.ts";
import * as m from "../src/paraglide/messages.js";
import type { Dashboard, Manifest } from "../src/registry.ts";
import { writeAtomic } from "./files.ts";
import { runConcurrently } from "./http.ts";
import { loadOgFonts } from "./og/fonts.ts";
import {
  buildDashboardOgCard,
  buildHomeOgCard,
  type DashboardOgCardProps,
} from "./og/templates.ts";
import { sha256 } from "./registry.ts";

const root = resolve(import.meta.dirname, "..");
const defaultOutputDir = join(root, "public/og");
const defaultManifestPath = join(root, ".generated/og.json");
const ogModuleFiles = ["og/fonts.ts", "og/primitives.ts", "og/templates.ts"].map((file) =>
  resolve(import.meta.dirname, file),
);

export interface BuildOgOptions {
  outputDir?: string;
  manifestPath?: string;
  cacheDir?: string;
  fontCacheDir?: string;
  publicDir?: string;
  downloadsDir?: string;
  fonts?: RenderOptions["fonts"];
  fetchUpstream?: typeof fetch;
  now?: number;
}

interface OgRenderTask {
  /** Path relative to outputDir (e.g. `home.png` or `dashboards/nezha.png`). */
  relativePath: string;
  cacheKey: string;
  lang?: string;
  buildNode: () => Node;
}

async function readNonEmptyFile(filePath: string): Promise<Uint8Array | undefined> {
  if (!existsSync(filePath)) return undefined;
  const bytes = await readFile(filePath);
  return bytes.byteLength ? new Uint8Array(bytes) : undefined;
}

async function resolveIconBytes(
  dashboard: Dashboard,
  manifest: Manifest,
  downloadsDir: string,
): Promise<Uint8Array | undefined> {
  const icon = dashboardIcon(dashboard.icon, manifest);
  if (!icon) return undefined;
  if (icon.startsWith("data:image/")) {
    const bytes = new Uint8Array(await (await fetch(icon)).arrayBuffer());
    return bytes.byteLength ? bytes : undefined;
  }
  const asset = manifest.assets[icon];
  return asset ? readNonEmptyFile(join(downloadsDir, `${asset.sha256}.icon`)) : undefined;
}

async function renderSignature(): Promise<string> {
  const sources = await Promise.all(ogModuleFiles.map((file) => readFile(file)));
  return sha256(
    JSON.stringify({
      width: OG_WIDTH,
      height: OG_HEIGHT,
      modules: sources.map((bytes) => sha256(bytes)),
    }),
  );
}

async function pruneStaleOutputs(outputDir: string, expected: Set<string>): Promise<void> {
  const entries = await readdir(outputDir, { recursive: true, withFileTypes: true }).catch(
    () => [],
  );
  const staleFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      join(entry.parentPath, entry.name)
        .slice(outputDir.length + 1)
        .replaceAll("\\", "/"),
    )
    .filter((relativePath) => !expected.has(relativePath));

  await Promise.all(
    staleFiles.map((relativePath) => rm(join(outputDir, relativePath), { force: true })),
  );

  const touchedDirs = new Set(
    staleFiles.filter((file) => file.includes("/")).map((file) => dirname(file)),
  );
  await Promise.all(
    [...touchedDirs].map(async (dir) => {
      const remaining = await readdir(join(outputDir, dir)).catch(() => []);
      if (!remaining.length) await rm(join(outputDir, dir), { recursive: true, force: true });
    }),
  );
}

export async function buildOgImages(
  manifest: Manifest,
  {
    outputDir = defaultOutputDir,
    manifestPath = outputDir === defaultOutputDir ? defaultManifestPath : undefined,
    cacheDir = join(root, ".cache/og"),
    fontCacheDir = join(root, ".cache/fonts"),
    publicDir = join(root, "public"),
    downloadsDir = join(root, ".cache/downloads"),
    fonts,
    fetchUpstream = fetch,
    now = Date.now(),
  }: BuildOgOptions = {},
): Promise<string[]> {
  const host = new URL(manifest.registryURL).host;
  const siteName = manifest.registry.name;
  const count = manifest.registry.dashboards.length;
  // Hash all OG template/font sources so style or font changes invalidate cached renders automatically.
  const signature = await renderSignature();

  const homeTasks: OgRenderTask[] = locales.map((locale) => {
    const props = {
      siteName,
      host,
      locale,
      eyebrow: m.hero_eyebrow({}, { locale }),
      heading: m.hero_heading({}, { locale }),
      description: m.hero_description({}, { locale }),
      dashboardCountLabel: m.dashboard_count({ count }, { locale }),
    };
    return {
      relativePath: homeOgImagePath(locale).slice("/og/".length),
      cacheKey: sha256(JSON.stringify({ signature, kind: "home", ...props })),
      lang: locale,
      buildNode: () => buildHomeOgCard(props),
    };
  });

  const dashboardTasks: OgRenderTask[] = await Promise.all(
    manifest.registry.dashboards.map(async (dashboard) => {
      const repository = manifest.dashboardRepositories[dashboard.id];
      const firstPreview = dashboardPreviews(dashboard, manifest)[0];
      const avatar = dashboard.author ? avatarPath(dashboard.author) : undefined;
      const [iconBytes, avatarBytes, previewBytes] = await Promise.all([
        resolveIconBytes(dashboard, manifest, downloadsDir),
        avatar ? readNonEmptyFile(join(publicDir, avatar.slice(1))) : undefined,
        firstPreview ? readNonEmptyFile(join(publicDir, firstPreview.path.slice(1))) : undefined,
      ]);
      const card: DashboardOgCardProps = {
        siteName,
        host,
        name: dashboard.name,
        description:
          dashboardSummary(dashboard, manifest, "en") ??
          m.fallback_description({}, { locale: "en" }),
        version: dashboard.version,
        category: dashboard.category,
        author: dashboard.author,
        license: dashboard.license,
        stars: repository ? (manifest.projectStars[repository] ?? null) : null,
        iconBytes,
        avatarBytes,
        previewBytes,
      };
      const { iconBytes: _i, avatarBytes: _a, previewBytes: _p, ...textProps } = card;
      return {
        relativePath: dashboardOgImagePath(dashboard.id).slice("/og/".length),
        cacheKey: sha256(
          JSON.stringify({
            signature,
            kind: "dashboard",
            ...textProps,
            iconHash: iconBytes ? sha256(iconBytes) : null,
            avatarHash: avatarBytes ? sha256(avatarBytes) : null,
            previewHash: previewBytes ? sha256(previewBytes) : null,
          }),
        ),
        buildNode: () => buildDashboardOgCard(card),
      };
    }),
  );

  const tasks = [...homeTasks, ...dashboardTasks];
  const uncached: OgRenderTask[] = [];
  const sizes = new Map<string, number>();

  await Promise.all(
    tasks.map(async (task) => {
      const cached = await readNonEmptyFile(join(cacheDir, `${task.cacheKey}.png`));
      if (cached) {
        sizes.set(`/og/${task.relativePath}`, cached.byteLength);
        await writeAtomic(join(outputDir, task.relativePath), cached);
      } else {
        uncached.push(task);
      }
    }),
  );

  if (uncached.length) {
    const resolvedFonts = fonts ?? (await loadOgFonts(fontCacheDir, fetchUpstream, now));
    await runConcurrently(uncached, 4, async (task) => {
      const png = await render(task.buildNode(), {
        width: OG_WIDTH,
        height: OG_HEIGHT,
        format: "png",
        fonts: resolvedFonts,
        emoji: "from-font",
        ...(task.lang ? { lang: task.lang } : {}),
      });
      sizes.set(`/og/${task.relativePath}`, png.byteLength);
      await Promise.all([
        writeAtomic(join(cacheDir, `${task.cacheKey}.png`), png),
        writeAtomic(join(outputDir, task.relativePath), png),
      ]);
    });
  }

  await pruneStaleOutputs(outputDir, new Set(tasks.map((task) => task.relativePath)));
  if (manifestPath) {
    const orderedSizes = Object.fromEntries(
      [...sizes.entries()].sort(([a], [b]) => a.localeCompare(b)),
    );
    await writeAtomic(manifestPath, `${JSON.stringify(orderedSizes, null, 2)}\n`);
  }
  return tasks.map((task) => `/og/${task.relativePath}`);
}

if (import.meta.main) {
  const manifest: Manifest = JSON.parse(
    await readFile(join(root, ".generated/manifest.json"), "utf8"),
  );
  const paths = await buildOgImages(manifest);
  console.log(`Generated ${paths.length} OG images in public/og/.`);
}
