import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import generated from "../.generated/manifest.json";
import {
  buildStaticFiles,
  buildStaticHeaders,
  finalizeStaticCloudflareOutput,
} from "../scripts/build-static.ts";
import { sha256 } from "../scripts/registry.ts";
import { ASSET_CACHE, MEDIA_CACHE, PAGE_CACHE, type Manifest } from "../src/registry.ts";

const bytes = new TextEncoder().encode('\uFEFF<bar title="中文">\r\n</bar>\r\n');
const hash = sha256(bytes);
const barPath = `/dashboards/files/${hash}/sample.bar`;
const iconPath = `/dashboards/icons/${hash}`;

const sampleManifest: Manifest = {
  registryURL: "https://awesome.metrix.bar/dashboards/index.json",
  registry: {
    $schema: "https://metrix.bar/dashboards/schema.json",
    schema_version: 1,
    id: "awesome",
    name: "Awesome",
    dashboards: [
      {
        id: "sample",
        name: "Sample",
        file: `files/${hash}/sample.bar`,
        protocol_version: "0",
        version: "1.0.0",
        sha256: hash,
      },
    ],
  },
  indexETag: '"index-digest"',
  dashboardRepositories: { sample: "author/sample" },
  dashboardPreviews: {},
  dashboardPublishedAt: { sample: "2026-12-01T00:00:00.000Z" },
  projectStars: { "author/sample": 10 },
  assets: {
    [barPath]: {
      url: `https://raw.githubusercontent.com/author/sample/${"a".repeat(40)}/sample.bar`,
      sha256: hash,
      contentType: "application/octet-stream",
    },
    [iconPath]: {
      url: "https://example.com/icon.svg",
      sha256: hash,
      contentType: "image/svg+xml",
    },
  },
};

describe("pure static Worker build output", () => {
  it("emits exact verified bytes for registry files, feeds, discovery docs, and Markdown mirrors", async () => {
    const workdir = await mkdtemp(join(tmpdir(), "metrix-static-build-"));
    try {
      const publicDir = join(workdir, "public");
      const downloadsDir = join(workdir, "downloads");
      await mkdir(downloadsDir, { recursive: true });
      await writeFile(join(downloadsDir, `${hash}.bar`), bytes);
      await writeFile(join(downloadsDir, `${hash}.icon`), bytes);
      // Plant stale generated artifacts to verify pruning.
      await mkdir(join(publicDir, "dashboards/files/stale"), { recursive: true });
      await writeFile(join(publicDir, "dashboards/files/stale/old.bar"), "stale");

      const files = await buildStaticFiles(
        sampleManifest,
        { "/og/dashboards/sample.png": 1234 },
        { publicDir, downloadsDir },
      );

      expect(files).toContain("dashboards/index.json");
      expect(files).toContain(barPath.slice(1));
      expect(files).toContain(iconPath.slice(1));
      expect(files).toContain("robots.txt");
      expect(files).toContain("rss.xml");
      expect(files).toContain("sitemap.xml");
      expect(files).toContain("llms.txt");
      expect(files).toContain("index.md");
      expect(files).toContain("zh-Hans/dashboards/sample.md");

      expect(new Uint8Array(await readFile(join(publicDir, barPath.slice(1))))).toEqual(bytes);
      expect(new Uint8Array(await readFile(join(publicDir, iconPath.slice(1))))).toEqual(bytes);
      expect(existsSync(join(publicDir, "dashboards/files/stale/old.bar"))).toBe(false);
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  });

  it("rejects corrupted cached downloads whose SHA-256 does not match the manifest", async () => {
    const workdir = await mkdtemp(join(tmpdir(), "metrix-static-corrupt-"));
    try {
      const publicDir = join(workdir, "public");
      const downloadsDir = join(workdir, "downloads");
      await mkdir(downloadsDir, { recursive: true });
      await writeFile(join(downloadsDir, `${hash}.bar`), "tampered");
      await writeFile(join(downloadsDir, `${hash}.icon`), bytes);

      await expect(
        buildStaticFiles(
          sampleManifest,
          { "/og/dashboards/sample.png": 1234 },
          { publicDir, downloadsDir },
        ),
      ).rejects.toThrow("SHA-256 mismatch");
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  });

  it("generates Cloudflare _headers within the 100-rule limit with exact cache and icon MIME rules", () => {
    const headers = buildStaticHeaders(sampleManifest);
    const rules = headers.trim().split("\n\n");
    expect(rules.length).toBeLessThanOrEqual(100);
    expect(headers).toContain(`Cache-Control: ${PAGE_CACHE}`);
    expect(headers).toContain(`Cache-Control: ${MEDIA_CACHE}`);
    expect(headers).toContain(`Cache-Control: ${ASSET_CACHE}`);
    expect(headers).toContain(`${iconPath}\n  Content-Type: image/svg+xml`);
    expect(headers).toContain("/*.md\n");
    expect(buildStaticHeaders(generated).trim().split("\n\n").length).toBeLessThanOrEqual(100);
  });

  it("strips the Worker bundle and emits an assets-only worker.config.json", async () => {
    const workdir = await mkdtemp(join(tmpdir(), "metrix-static-cf-"));
    try {
      const clientDir = join(workdir, "dist/client");
      const workerDir = join(workdir, ".cloudflare/output/v0/workers/default");
      const assetsDir = join(workerDir, "assets");
      const bundleDir = join(workerDir, "bundle");
      await mkdir(clientDir, { recursive: true });
      await mkdir(assetsDir, { recursive: true });
      await mkdir(bundleDir, { recursive: true });
      await writeFile(join(bundleDir, "index.js"), "export default {}");
      await writeFile(join(assetsDir, "404.html"), "<html><head><title>404</title></head></html>");

      await finalizeStaticCloudflareOutput(workdir, sampleManifest, {
        name: "awesome-metrix-bar",
        compatibilityDate: "2026-11-04",
        workersDev: false,
        previewUrls: false,
      });

      expect(existsSync(bundleDir)).toBe(false);
      expect(existsSync(join(clientDir, "_headers"))).toBe(true);
      expect(existsSync(join(assetsDir, "_headers"))).toBe(true);
      const config = JSON.parse(await readFile(join(workerDir, "worker.config.json"), "utf8")) as {
        manifest?: unknown;
        env?: unknown;
        assets?: { htmlHandling?: string; notFoundHandling?: string };
        name: string;
      };
      expect(config.name).toBe("awesome-metrix-bar");
      expect(config.manifest).toBeUndefined();
      expect(config.env).toBeUndefined();
      expect(config.assets).toEqual({
        htmlHandling: "drop-trailing-slash",
        notFoundHandling: "404-page",
      });
      const notFoundHtml = await readFile(join(assetsDir, "404.html"), "utf8");
      expect(notFoundHtml).toContain('<meta name="robots" content="noindex" />');
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  });
});
