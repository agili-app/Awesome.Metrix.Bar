import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { buildOgImages } from "../scripts/build-og.ts";
import { detectPreviewImage } from "../scripts/image.ts";
import { loadOgFonts } from "../scripts/og/fonts.ts";
import { locales } from "../src/i18n.ts";
import {
  dashboardOgImagePath,
  homeOgImagePath,
  OG_CONTENT_TYPE,
  OG_HEIGHT,
  OG_WIDTH,
} from "../src/og.ts";
import type { Manifest } from "../src/registry.ts";

const directories: string[] = [];

async function temporary() {
  const root = await mkdtemp(join(tmpdir(), "metrix-og-"));
  directories.push(root);
  return {
    outputDir: join(root, "public/og"),
    manifestPath: join(root, ".generated/og.json"),
    cacheDir: join(root, ".cache/og"),
    fontCacheDir: join(root, ".cache/fonts"),
    publicDir: join(root, "public"),
    downloadsDir: join(root, ".cache/downloads"),
  };
}

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
  vi.restoreAllMocks();
});

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>';
const SAMPLE_SVG_BASE64 = `data:image/svg+xml;base64,${Buffer.from(SAMPLE_SVG).toString("base64")}`;
const SAMPLE_SVG_ENCODED = `data:image/svg+xml,${encodeURIComponent(SAMPLE_SVG)}`;

// 1x1 solid PNG valid for image decoding in Takumi.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function createManifest(): Manifest {
  const hash = "a".repeat(64);
  const iconHash = "b".repeat(64);
  return {
    registryURL: "https://awesome.metrix.bar/dashboards/index.json",
    registry: {
      $schema: "https://metrix.bar/dashboards/schema.json",
      schema_version: 1,
      id: "awesome",
      name: "Awesome.Metrix.Bar",
      dashboards: [
        {
          id: "with-preview",
          name: "Preview Dashboard",
          file: `files/${hash}/with-preview.bar`,
          protocol_version: "0",
          version: "1.2.3",
          sha256: hash,
          category: "monitoring",
          author: "miantiao-me",
          license: "Apache-2.0",
          description: "Monitor servers and live alerts with a background preview card.",
          icon: SAMPLE_SVG_BASE64,
        },
        {
          id: "plain-card",
          name: "Plain Card",
          file: `files/${hash}/plain-card.bar`,
          protocol_version: "0",
          version: "0.5.0",
          sha256: hash,
          category: "utilities",
          author: "unknown-author",
          license: "MIT",
          description: "A long description ".repeat(20).trim(),
          icon: SAMPLE_SVG_ENCODED,
        },
        {
          id: "pinned-icon",
          name: "Pinned Icon",
          file: `files/${hash}/pinned-icon.bar`,
          protocol_version: "0",
          version: "1.0.0",
          sha256: hash,
          icon: `https://awesome.metrix.bar/dashboards/icons/${iconHash}`,
        },
        {
          id: "minimal",
          name: "Minimal",
          file: `files/${hash}/minimal.bar`,
          protocol_version: "0",
          version: "1.0.0",
          sha256: hash,
          icon: "lucide:monitor",
        },
      ],
    },
    indexETag: '"etag"',
    assets: {
      [`/dashboards/icons/${iconHash}`]: {
        url: "https://example.com/icon.png",
        sha256: iconHash,
        contentType: "image/png",
      },
    },
    dashboardRepositories: {
      "with-preview": "miantiao-me/demo",
      "plain-card": "someone/plain",
      "pinned-icon": "someone/pinned",
      minimal: "someone/minimal",
    },
    dashboardPreviews: {
      "with-preview": [
        {
          path: "/previews/with-preview-1.png",
          width: 1,
          height: 1,
          contentType: "image/png",
        },
      ],
    },
    dashboardPublishedAt: {},
    dashboardUpdatedAt: {},
    projectStars: {
      "miantiao-me/demo": 42,
      "someone/plain": null,
      "someone/pinned": 7,
      "someone/minimal": 0,
    },
  };
}

describe("OG image generation", () => {
  it("renders valid 1200x630 PNGs for every locale home and dashboard, reuses cache, and prunes stale files", async () => {
    const dirs = await temporary();
    await mkdir(join(dirs.publicDir, "previews"), { recursive: true });
    await mkdir(join(dirs.publicDir, "avatars"), { recursive: true });
    await mkdir(dirs.downloadsDir, { recursive: true });
    await writeFile(join(dirs.publicDir, "previews/with-preview-1.png"), TINY_PNG);
    await writeFile(join(dirs.publicDir, "avatars/miantiao-me.webp"), TINY_PNG);
    await writeFile(join(dirs.downloadsDir, `${"b".repeat(64)}.icon`), TINY_PNG);

    const manifest = createManifest();
    const expectedPaths = [
      ...locales.map((locale) => homeOgImagePath(locale)),
      ...manifest.registry.dashboards.map(({ id }) => dashboardOgImagePath(id)),
    ];

    const first = await buildOgImages(manifest, { ...dirs, fonts: [] });
    expect(first).toEqual(expectedPaths);

    const expectedSizes: Record<string, number> = {};
    for (const ogPath of expectedPaths) {
      const bytes = await readFile(join(dirs.publicDir, ogPath.slice(1)));
      expectedSizes[ogPath] = bytes.byteLength;
      expect(detectPreviewImage(bytes)).toEqual({
        contentType: OG_CONTENT_TYPE,
        extension: "png",
        width: OG_WIDTH,
        height: OG_HEIGHT,
      });
    }
    expect(JSON.parse(await readFile(dirs.manifestPath, "utf8"))).toEqual(expectedSizes);

    // Identical inputs hit .cache/og without touching network fonts.
    const fetchSpy = vi.fn<typeof fetch>();
    await buildOgImages(manifest, { ...dirs, fetchUpstream: fetchSpy });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.parse(await readFile(dirs.manifestPath, "utf8"))).toEqual(expectedSizes);

    // Removing dashboards and adding stale files prunes all stale outputs and cache entries cleanly.
    await writeFile(join(dirs.outputDir, "stale.png"), "stale");
    await writeFile(join(dirs.outputDir, "dashboards/removed.png"), "stale");
    await writeFile(join(dirs.cacheDir, "stale-cache.png"), "stale");
    const reduced = structuredClone(manifest);
    reduced.registry.dashboards = reduced.registry.dashboards.slice(0, 1);
    await buildOgImages(reduced, { ...dirs, fonts: [] });

    expect(await readdir(dirs.outputDir)).not.toContain("stale.png");
    expect(await readdir(join(dirs.outputDir, "dashboards"))).toEqual(["with-preview.png"]);
    expect(await readdir(dirs.cacheDir)).toHaveLength(locales.length + 1);
    expect(await readdir(dirs.cacheDir)).not.toContain("stale-cache.png");
    const reducedSizes = JSON.parse(await readFile(dirs.manifestPath, "utf8")) as Record<
      string,
      number
    >;
    expect(Object.keys(reducedSizes).sort()).toEqual(
      [
        ...locales.map((locale) => homeOgImagePath(locale)),
        dashboardOgImagePath("with-preview"),
      ].sort(),
    );
    expect(reducedSizes[dashboardOgImagePath("with-preview")]).toBe(
      expectedSizes[dashboardOgImagePath("with-preview")],
    );
  });

  it("caches font stylesheets with fallback on refresh error and keeps immutable font files", async () => {
    const { fontCacheDir } = await temporary();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fontURL = "https://fonts.gstatic.com/s/inter/v18/sample.woff2";
    const css = `@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; src: url(${fontURL}) format('woff2'); }`;
    const fontBytes = new Uint8Array([1, 2, 3, 4]);
    const upstream = vi.fn<typeof fetch>(async (input) => {
      const href =
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (href === fontURL) return new Response(fontBytes, { status: 200 });
      return new Response(css, { status: 200, headers: { "Content-Type": "text/css" } });
    });

    const first = await loadOgFonts(fontCacheDir, upstream);
    expect(first).toHaveLength(1);
    expect(new Uint8Array(await first[0]!.data())).toEqual(fontBytes);
    expect(upstream).toHaveBeenCalledTimes(2);
    await writeFile(join(fontCacheDir, "obsolete.woff2"), "stale");

    // Within TTL, neither the CSS stylesheet nor the immutable woff2 hits upstream again, and stale fonts are pruned.
    const cached = await loadOgFonts(fontCacheDir, upstream);
    expect(new Uint8Array(await cached[0]!.data())).toEqual(fontBytes);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(await readdir(fontCacheDir)).not.toContain("obsolete.woff2");

    // After TTL expires, CSS refresh errors fall back to cache and immutable woff2 stays cached.
    upstream.mockRejectedValue(new Error("offline"));
    const fallback = await loadOgFonts(fontCacheDir, upstream, Date.now() + 86_401_000);
    expect(new Uint8Array(await fallback[0]!.data())).toEqual(fontBytes);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
