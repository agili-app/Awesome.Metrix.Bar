import { describe, expect, it } from "vite-plus/test";
import sources from "../registry/sources.json";
import { assertReleaseTransition, validateSources } from "../scripts/config.ts";
import type { Source } from "../scripts/config.ts";

const validSources = validateSources(sources);

function source(): Source {
  return structuredClone(validSources.dashboards[0]!);
}

function withSource(item: Source) {
  return { ...sources, dashboards: [item] };
}

describe("source configuration", () => {
  it("accepts a single pinned latest release and valid version transitions", () => {
    const item = source();
    const next = { commit: "b".repeat(40), version: "2.0.0", sha256: "b".repeat(64) };
    expect(() => assertReleaseTransition(item.release, next)).not.toThrow();
    expect(validateSources(withSource({ ...item, release: next })).dashboards[0]!.release).toEqual(
      next,
    );
  });

  it("rejects changed bytes at the same version", () => {
    const item = source();
    const next = { ...item.release, commit: "b".repeat(40), sha256: "b".repeat(64) };
    expect(() => assertReleaseTransition(item.release, next)).toThrow(
      "Same version has different bytes",
    );
  });

  it("allows an unchanged file at a newer commit", () => {
    const item = source();
    const next = { ...item.release, commit: "b".repeat(40) };
    expect(() => assertReleaseTransition(item.release, next)).not.toThrow();
  });

  it.each(["2.0.0+build.4", "2.0.0-beta.1+build.4"])("accepts strict SemVer %s", (version) => {
    const item = source();
    item.release = { commit: "b".repeat(40), version, sha256: "b".repeat(64) };
    expect(() => validateSources(withSource(item))).not.toThrow();
  });

  it("requires a precedence increase when build metadata and bytes change", () => {
    const previous = { commit: "a".repeat(40), version: "2.0.0+first", sha256: "a".repeat(64) };
    const next = { commit: "b".repeat(40), version: "2.0.0+second", sha256: "b".repeat(64) };
    expect(() => assertReleaseTransition(previous, next)).toThrow(
      "Same version has different bytes",
    );
  });

  it.each(["v1.0.0", "1.0", "1.0.0 ", " 1.0.0", "01.0.0", "1.0.0+"])(
    "rejects non-strict SemVer %s",
    (version) => {
      const item = source();
      item.release = { ...item.release, version };
      expect(() => validateSources(withSource(item))).toThrow("Invalid SemVer");
    },
  );

  it("rejects a rollback, duplicate IDs, and unpinned refs", () => {
    const item = source();
    expect(() =>
      assertReleaseTransition(item.release, { ...item.release, version: "0.1.0" }),
    ).toThrow("Version rollback");
    expect(() => validateSources({ ...sources, dashboards: [source(), source()] })).toThrow(
      "duplicate source id",
    );
    const unpinned = source();
    unpinned.release.commit = "main";
    expect(() => validateSources(withSource(unpinned))).toThrow("full commit");
  });

  it.each([
    { ...sources, tools: undefined },
    { ...sources, dashboards: [{ ...source(), release: undefined }] },
    { ...sources, dashboards: [{ ...source(), releases: [source().release] }] },
    {
      ...sources,
      dashboards: [{ ...source(), release: { ...source().release, path: "legacy.bar" } }],
    },
    {
      ...sources,
      dashboards: [{ ...source(), release: { ...source().release, repository: "a/b" } }],
    },
    { ...sources, registry: { ...sources.registry, origin: "http://example.com" } },
    { ...sources, registry: { ...sources.registry, origin: "https://example.com/path" } },
    {
      ...sources,
      tools: { ...sources.tools, builder: { ...sources.tools.builder, sha256: "invalid" } },
    },
  ])("rejects missing, misspelled, or invalid fields %#", (config) => {
    expect(() => validateSources(config)).toThrow();
  });

  it.each(["/a.bar", "../a.bar", "a/../b.bar", "a\\b.bar", "a.bar?x=1", "a.bar\n", "a//b.bar"])(
    "rejects unsafe source path %j",
    (path) => {
      expect(() => validateSources({ ...sources, dashboards: [{ ...source(), path }] })).toThrow(
        "Invalid source path",
      );
    },
  );

  it("allows up to six optional preview URLs with dark and localized variants and rejects invalid entries", () => {
    const makePreview = (index: number) => ({
      url: `https://example.com/preview-${index}.webp`,
      alt: `Preview ${index}`,
    });
    expect(
      validateSources(withSource({ ...source(), previews: [] })).dashboards[0]!.previews,
    ).toEqual([]);
    expect(
      validateSources({
        ...sources,
        dashboards: [{ ...source(), previews: ["https://example.com/plain.png", makePreview(2)] }],
      }).dashboards[0]!.previews,
    ).toEqual([{ url: "https://example.com/plain.png" }, makePreview(2)]);
    expect(() =>
      validateSources(
        withSource({
          ...source(),
          previews: [
            {
              url: "https://example.com/panel-light.webp",
              darkUrl: "https://example.com/panel-dark.webp",
              alt: "Panel",
              locales: {
                "zh-Hans": {
                  url: "https://example.com/panel-zh-light.webp",
                  darkUrl: "https://example.com/panel-zh-dark.webp",
                  alt: "面板",
                },
              },
            },
            makePreview(2),
            makePreview(3),
            makePreview(4),
            makePreview(5),
            makePreview(6),
          ],
        }),
      ),
    ).not.toThrow();
    expect(() =>
      validateSources(
        withSource({
          ...source(),
          previews: Array.from({ length: 7 }, (_, index) => makePreview(index + 1)),
        }),
      ),
    ).toThrow();
    expect(() =>
      validateSources(
        withSource({
          ...source(),
          previews: [makePreview(1), { url: makePreview(1).url, alt: "Duplicate" }],
        }),
      ),
    ).toThrow("Duplicate preview URL");
    expect(() =>
      validateSources(
        withSource({
          ...source(),
          previews: [{ url: makePreview(1).url, darkUrl: makePreview(1).url }],
        }),
      ),
    ).toThrow("Dark preview URL duplicates default URL");
    expect(() =>
      validateSources({
        ...sources,
        dashboards: [
          {
            ...source(),
            previews: [
              {
                url: "https://example.com/a.webp",
                locales: { "zh-CN": { url: "https://example.com/a-zh.webp" } },
              },
            ],
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      validateSources({
        ...sources,
        dashboards: [{ ...source(), previews: ["http://insecure.example/a.png"] }],
      }),
    ).toThrow();
  });

  it("requires valid ISO addedAt timestamps with timezone offsets", () => {
    expect(() =>
      validateSources({ ...sources, dashboards: [{ ...source(), addedAt: undefined }] }),
    ).toThrow();
    for (const addedAt of ["2026-11-30T09:36:33Z", "2026-11-30T17:36:33+08:00"]) {
      expect(() => validateSources(withSource({ ...source(), addedAt }))).not.toThrow();
    }
    for (const addedAt of ["2026-11-30", "2026-11-30T09:36:33", "2026-02-30T00:00:00Z"]) {
      expect(() => validateSources(withSource({ ...source(), addedAt }))).toThrow();
    }
  });
});
