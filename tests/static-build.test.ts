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
import { AGENT_HEADERS } from "../src/agents/http.ts";
import { ASSET_CACHE, MEDIA_CACHE, PAGE_CACHE, type Manifest } from "../src/registry.ts";

interface ParsedHeaderRule {
  path: string;
  set: Record<string, string>;
  unset: string[];
}

function parseHeadersFile(content: string): ParsedHeaderRule[] {
  return content
    .trim()
    .split("\n\n")
    .map((block) => {
      const [path, ...lines] = block.split("\n");
      const set: Record<string, string> = {};
      const unset: string[] = [];
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith("! ")) {
          unset.push(line.slice(2).trim());
        } else {
          const separator = line.indexOf(":");
          set[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
        }
      }
      return { path: path ?? "", set, unset };
    });
}

function compileRuleRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"))
    .join("(?<splat>.*)")
    .replaceAll(/:([A-Za-z]\w*)/g, "(?<$1>[^/]+)");
  return new RegExp(`^${escaped}$`);
}

function evaluateEdgeHeaders(rules: ParsedHeaderRule[], pathname: string): Headers {
  const headers = new Headers({ "Cache-Control": "public, max-age=0, must-revalidate" });
  const setMap = new Set<string>();
  for (const rule of rules) {
    if (!compileRuleRegExp(rule.path).test(pathname)) continue;
    for (const key of rule.unset) headers.delete(key);
    for (const [key, value] of Object.entries(rule.set)) {
      if (setMap.has(key.toLowerCase())) headers.append(key, value);
      else {
        headers.set(key, value);
        setMap.add(key.toLowerCase());
      }
    }
  }
  return headers;
}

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
  dashboardUpdatedAt: { sample: "2026-12-01T00:00:00.000Z" },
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

  it("generates ASCII-ordered Cloudflare _headers within the 100-rule limit with collision-free rules", () => {
    const headers = buildStaticHeaders(sampleManifest);
    const rules = parseHeadersFile(headers);
    const sortedRules = [...rules].sort((left, right) =>
      left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
    );
    expect(rules.map(({ path }) => path)).toEqual(sortedRules.map(({ path }) => path));
    expect(rules.length).toBeLessThanOrEqual(100);
    expect(parseHeadersFile(buildStaticHeaders(generated)).length).toBeLessThanOrEqual(100);

    for (const activeRules of [rules, sortedRules]) {
      for (const page of ["/", "/zh-Hans", "/dashboards/sample", "/zh-Hans/dashboards/sample"]) {
        const result = evaluateEdgeHeaders(activeRules, page);
        expect(result.get("Cache-Control")).toBe(PAGE_CACHE);
        expect(result.get("X-Robots-Tag")).toBeNull();
        expect(result.get("X-Content-Type-Options")).toBe("nosniff");
        expect(result.get("Link")).toBe(AGENT_HEADERS.Link);
        expect(result.get("Content-Signal")).toBe(AGENT_HEADERS["Content-Signal"]);
      }

      for (const mdPath of [
        "/index.md",
        "/zh-Hans.md",
        "/dashboards/sample.md",
        "/zh-Hans/dashboards/sample.md",
        "/.well-known/agent-skills/metrix-dashboards/SKILL.md",
      ]) {
        const result = evaluateEdgeHeaders(activeRules, mdPath);
        expect(result.get("Content-Type")).toBe("text/markdown; charset=utf-8");
        expect(result.get("Cache-Control")).toBe(PAGE_CACHE);
        expect(result.get("Access-Control-Allow-Origin")).toBe("*");
        expect(result.get("X-Robots-Tag")).toBeNull();
        expect(result.get("Link")).toBe(AGENT_HEADERS.Link);
        expect(result.get("Content-Signal")).toBe(AGENT_HEADERS["Content-Signal"]);
      }

      const apiCatalog = evaluateEdgeHeaders(activeRules, "/.well-known/api-catalog");
      expect(apiCatalog.get("Cache-Control")).toBe(PAGE_CACHE);
      expect(apiCatalog.get("X-Robots-Tag")).toBeNull();
      expect(apiCatalog.get("Link")).toBe(AGENT_HEADERS.Link);

      const indexJson = evaluateEdgeHeaders(activeRules, "/dashboards/index.json");
      expect(indexJson.get("Content-Type")).toBe("application/json; charset=utf-8");
      expect(indexJson.get("Cache-Control")).toBe(PAGE_CACHE);
      expect(indexJson.get("X-Robots-Tag")).toBe("noindex");
      expect(indexJson.get("Link")).toBeNull();

      const bar = evaluateEdgeHeaders(activeRules, barPath);
      expect(bar.get("Content-Type")).toBe("application/octet-stream");
      expect(bar.get("Cache-Control")).toBe(ASSET_CACHE);
      expect(bar.get("X-Robots-Tag")).toBe("noindex");

      const icon = evaluateEdgeHeaders(activeRules, iconPath);
      expect(icon.get("Content-Type")).toBe("image/svg+xml");
      expect(icon.get("Cache-Control")).toBe(ASSET_CACHE);

      const avatar = evaluateEdgeHeaders(activeRules, "/avatars/sample.webp");
      expect(avatar.get("Cache-Control")).toBe(MEDIA_CACHE);
      expect(avatar.get("X-Robots-Tag")).toBeNull();

      for (const unknown of [
        "/unknown-page",
        "/it",
        "/en",
        "/zh-CN",
        "/zh-TW",
        "/zh-Hans/rss.xml",
      ]) {
        const result = evaluateEdgeHeaders(activeRules, unknown);
        expect(result.get("Cache-Control")).toBe("no-store");
        expect(result.get("X-Robots-Tag")).toBe("noindex");
      }
    }
  });

  it("strips the Worker bundle and emits an assets-only worker.config.json", async () => {
    const workdir = await mkdtemp(join(tmpdir(), "metrix-static-cf-"));
    try {
      const clientDir = join(workdir, "dist/client");
      const workerDir = join(workdir, ".cloudflare/output/v1/workers/default");
      const assetsDir = join(workerDir, "assets");
      const bundleDir = join(workerDir, "bundle");
      await mkdir(clientDir, { recursive: true });
      await mkdir(assetsDir, { recursive: true });
      await mkdir(bundleDir, { recursive: true });
      await writeFile(join(bundleDir, "index.js"), "export default {}");
      await writeFile(join(assetsDir, "404.html"), "<html><head><title>404</title></head></html>");

      const settings = {
        name: "awesome-metrix-bar",
        compatibilityDate: "2026-11-04",
        workersDev: false,
        previewUrls: false,
      };
      await expect(
        finalizeStaticCloudflareOutput(workdir, sampleManifest, settings),
      ).rejects.toThrow("Missing dashboard index");
      await mkdir(join(assetsDir, "dashboards"));
      await writeFile(join(assetsDir, "dashboards/index.json"), "{}");
      await finalizeStaticCloudflareOutput(workdir, sampleManifest, settings);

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
