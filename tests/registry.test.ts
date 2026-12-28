import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import sources from "../registry/sources.json";
import generated from "../.generated/manifest.json";
import { completeEntry, sha256, validateRegistry } from "../scripts/registry.ts";
import { download } from "../scripts/download.ts";
import { buildRegistry } from "../scripts/build-registry.ts";
import { parseBar } from "../scripts/parse-bar.ts";
import type { Source } from "../scripts/config.ts";
import { sortedDashboards } from "../src/catalog.ts";
import type { Manifest, Registry } from "../src/registry.ts";

const mockStars: Record<string, number | null> = {
  "author/history": 120,
  "author/shared": 18,
  "author/popular": 25,
  "author/unknown": null,
};

vi.mock("../scripts/build-stars.ts", () => ({
  buildStars: async (repositories: string[]) =>
    Object.fromEntries(
      repositories.map((repository) => [
        repository,
        repository in mockStars ? mockStars[repository]! : 120,
      ]),
    ),
}));

const manifest: Manifest = generated;

const [builder, schemaFile] = await Promise.all([
  download(sources.tools.builder, "mjs"),
  download(sources.tools.schema, "json"),
]);
const schema = JSON.parse(schemaFile.bytes.toString()) as object;

describe("registry generation", () => {
  it("uses file metadata, preserves raw bytes, and supplements a missing license", async () => {
    const raw = Buffer.from(
      '<bar protocol-version="0" id="sample" title="Sample" version="1.2.3">\r\n<docs>Line one\nLine two</docs>\n<script><![CDATA[throw new Error("must not execute");]]></script>\n</bar>\r\n',
    );
    const parsed = await parseBar(builder.path, raw, "sample.bar", "sample");
    const release = { commit: "a".repeat(40), version: "1.2.3", sha256: sha256(raw) };
    const item: Source = {
      id: "sample",
      repository: "author/sample",
      path: "sample.bar",
      author: "author",
      license: "Apache-2.0",
      addedAt: "2026-11-30T00:00:00Z",
      release,
    };
    const entry = completeEntry(parsed, item, release);
    expect(entry.version).toBe("1.2.3");
    expect(entry.docs).toBe("Line one\nLine two");
    expect(entry.license).toBe("Apache-2.0");
    expect(entry.sha256).toBe(sha256(raw));
    expect(entry.source).toContain(release.commit);
    expect(() => completeEntry(parsed, item, { ...release, version: "0.0.0" })).toThrow("metadata");
    expect(() => completeEntry({ ...parsed, protocol_version: "1" }, item, release)).toThrow(
      "Unsupported dashboard protocol",
    );
    expect(completeEntry({ ...parsed, license: "MIT" }, item, release).license).toBe("MIT");
  });

  it("publishes only the latest release, prunes stale download caches, and writes atomically during concurrent builds", async () => {
    const output = await mkdtemp(join(tmpdir(), "metrix-registry-latest-"));
    const downloadsDir = join(output, "downloads");
    const icon = {
      url: "https://example.com/icon.svg",
      sha256: sha256("<svg/>"),
      contentType: "image/svg+xml",
    };
    const raw = Buffer.from(
      `<bar protocol-version="0" id="sample-history" title="History" version="1.1.0" icon="${icon.url}"><script>export default {};</script></bar>`,
    );
    const hash = sha256(raw);
    const release = { commit: "b".repeat(40), version: "1.1.0", sha256: hash, icon };
    const item: Source = {
      id: "sample-history",
      repository: "author/history",
      path: "history.bar",
      author: "author",
      license: "MIT",
      addedAt: "2026-11-30T17:36:33+08:00",
      release,
    };
    try {
      await Promise.all([
        writeFile(join(output, "stale.tmp"), "placeholder").then(() =>
          rm(join(output, "stale.tmp")),
        ),
        download(sources.tools.builder, "mjs", downloadsDir),
        download(sources.tools.schema, "json", downloadsDir),
      ]);
      await Promise.all([
        writeFile(join(downloadsDir, `${icon.sha256}.icon`), "<svg/>"),
        writeFile(join(downloadsDir, `${hash}.bar`), raw),
        writeFile(join(downloadsDir, "stale-old.bar"), "stale"),
        writeFile(join(downloadsDir, "stale-old.icon"), "stale"),
      ]);
      const [result] = await Promise.all([
        buildRegistry(
          { ...sources, dashboards: [item] },
          output,
          join(output, "previews"),
          undefined,
          downloadsDir,
          false,
        ),
        buildRegistry(
          { ...sources, dashboards: [item] },
          output,
          join(output, "previews"),
          undefined,
          downloadsDir,
          false,
        ),
      ]);
      expect(JSON.parse(await readFile(join(output, "manifest.json"), "utf8"))).toEqual(result);
      expect(result.registry.dashboards).toHaveLength(1);
      expect(result.dashboardRepositories).toEqual({ "sample-history": "author/history" });
      expect(result.dashboardPublishedAt).toEqual({ "sample-history": "2026-11-30T09:36:33.000Z" });
      expect(result.dashboardUpdatedAt).toEqual(result.dashboardPublishedAt);
      expect(result.projectStars).toEqual({ "author/history": 120 });
      expect(result.registry).not.toHaveProperty("projectStars");
      expect(result.registry.dashboards[0]!.version).toBe("1.1.0");
      expect(Object.keys(result.assets)).toHaveLength(2);
      expect(result.registry.dashboards[0]!.icon).toBe(
        `${sources.registry.origin}/dashboards/icons/${icon.sha256}`,
      );
      expect(result.assets[`/dashboards/icons/${icon.sha256}`]).toEqual(icon);
      const barPath = `/dashboards/files/${release.sha256}/history.bar`;
      expect(result.assets[barPath]!.url).toContain(release.commit);
      expect(result.assets[barPath]!.sha256).toBe(release.sha256);

      const published = await readFile(join(output, "manifest.json"), "utf8");
      await expect(
        buildRegistry(
          {
            ...sources,
            dashboards: [{ ...item, release: { ...release, icon: undefined } }],
          },
          output,
          join(output, "previews"),
          undefined,
          downloadsDir,
          false,
        ),
      ).rejects.toThrow("Remote icon needs a pinned release.icon");
      expect(await readFile(join(output, "manifest.json"), "utf8")).toBe(published);

      await buildRegistry(
        { ...sources, dashboards: [item] },
        output,
        join(output, "previews"),
        undefined,
        downloadsDir,
        true,
      );
      expect((await readdir(downloadsDir)).toSorted()).toEqual(
        [
          basename(builder.path),
          basename(schemaFile.path),
          `${hash}.bar`,
          `${icon.sha256}.icon`,
        ].toSorted(),
      );
    } finally {
      await rm(output, { recursive: true, force: true });
    }
  });

  it("publishes each configured latest release in weighted star order with same-origin immutable paths", async () => {
    expect(() => validateRegistry(manifest.registry, schema)).not.toThrow();
    expect(manifest.registry.dashboards).toHaveLength(sources.dashboards.length);
    expect(manifest.registry.dashboards.map(({ id }) => id)).toEqual(
      sortedDashboards(manifest).map(({ id }) => id),
    );
    for (const item of sources.dashboards) {
      const entry = manifest.registry.dashboards.find(({ id }) => id === item.id)!;
      const { release } = item;
      expect(entry.version).toBe(release.version);
      expect(entry.sha256).toBe(release.sha256);
      const url = new URL(entry.file, `${sources.registry.origin}/dashboards/index.json`);
      expect(url.origin).toBe(sources.registry.origin);
      const assets = manifest.assets;
      expect(assets[url.pathname]!.sha256).toBe(entry.sha256);
      expect(assets[url.pathname]!.url).toContain(release.commit);
      if (entry.icon?.startsWith("https:")) {
        const icon = new URL(entry.icon);
        expect(icon.origin).toBe(sources.registry.origin);
        expect(assets[icon.pathname]).toBeDefined();
      }
    }
    const index = `${JSON.stringify(manifest.registry, null, 2)}\n`;
    expect(manifest.indexETag).toBe(`"${sha256(index)}"`);

    const output = await mkdtemp(join(tmpdir(), "metrix-registry-order-"));
    const downloadsDir = join(output, "downloads");
    try {
      await Promise.all([
        download(sources.tools.builder, "mjs", downloadsDir),
        download(sources.tools.schema, "json", downloadsDir),
      ]);
      const configured: Source[] = [];
      for (const [id, repository] of [
        ["unknown-item", "author/unknown"],
        ["shared-b", "author/shared"],
        ["shared-a", "author/shared"],
        ["popular-item", "author/popular"],
      ] as const) {
        const raw = Buffer.from(
          `<bar protocol-version="0" id="${id}" title="${id}" version="1.0.0"><script>export default {};</script></bar>`,
        );
        const hash = sha256(raw);
        await writeFile(join(downloadsDir, `${hash}.bar`), raw);
        configured.push({
          id,
          repository,
          path: `${id}.bar`,
          author: "author",
          license: "MIT",
          addedAt: "2026-11-30T00:00:00Z",
          release: { commit: "a".repeat(40), version: "1.0.0", sha256: hash },
        });
      }
      const built = await buildRegistry(
        { ...sources, dashboards: configured },
        output,
        join(output, "previews"),
        undefined,
        downloadsDir,
        false,
      );
      expect(built.registry.dashboards.map(({ id }) => id)).toEqual([
        "popular-item",
        "shared-a",
        "shared-b",
        "unknown-item",
      ]);
      expect(built.indexETag).toBe(`"${sha256(`${JSON.stringify(built.registry, null, 2)}\n`)}"`);
    } finally {
      await rm(output, { recursive: true, force: true });
    }
  });

  it("rejects duplicate entries and unsafe file paths", () => {
    const registry: Registry = structuredClone(manifest.registry);
    registry.dashboards.push(registry.dashboards[0]!);
    expect(() => validateRegistry(registry, schema)).toThrow("Duplicate dashboard id");
    for (const file of [
      "https://evil.example/a.bar",
      "/a.bar",
      "files/../a.bar",
      "files/%2e%2e/a.bar",
      "files/a.bar?x=1",
    ]) {
      const invalid = structuredClone(manifest.registry);
      invalid.dashboards[0] = { ...invalid.dashboards[0]!, file };
      expect(() => validateRegistry(invalid, schema)).toThrow();
    }
  });
});
