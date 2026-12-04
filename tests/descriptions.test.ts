import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import sources from "../registry/sources.json";
import {
  DESCRIPTION_LOCALES,
  DESCRIPTION_SUMMARY_MAX_LENGTH,
  loadDashboardDescriptions,
  validateDashboardDescription,
} from "../scripts/descriptions.ts";
import { locales } from "../src/i18n.ts";

const directories: string[] = [];

async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), "metrix-descriptions-"));
  directories.push(dir);
  return dir;
}

function createSampleDescription() {
  return Object.fromEntries(
    locales.map((locale) => [
      locale,
      {
        summary: `Track sample server metrics in ${locale}.`,
        overview: `Monitor sample server health and alerts from your menu bar and panel in ${locale}.`,
        highlights: [
          `Show live CPU and memory usage in ${locale}.`,
          `Inspect uptime and recent alerts in ${locale}.`,
        ],
        requirements: `Requires a reachable sample server URL in ${locale}.`,
      },
    ]),
  );
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("dashboard descriptions", () => {
  it("loads and validates complete 9-locale descriptions for every configured dashboard", async () => {
    const loaded = await loadDashboardDescriptions(
      sources.dashboards,
      resolve(import.meta.dirname, "../registry/descriptions"),
    );
    expect(Object.keys(loaded).sort()).toEqual(sources.dashboards.map(({ id }) => id).sort());
    for (const [id, localized] of Object.entries(loaded)) {
      expect(Object.keys(localized).sort(), `${id}: locale mismatch`).toEqual([...locales].sort());
      for (const locale of DESCRIPTION_LOCALES) {
        const entry = localized[locale]!;
        expect(entry.summary.length).toBeLessThanOrEqual(DESCRIPTION_SUMMARY_MAX_LENGTH);
        expect(entry.highlights.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("rejects missing locales, line breaks, overly long summaries, invalid highlight counts, and unknown keys", () => {
    const valid = createSampleDescription();
    expect(() => validateDashboardDescription(valid)).not.toThrow();

    const missingLocale = structuredClone(valid);
    delete missingLocale.pt;
    expect(() => validateDashboardDescription(missingLocale)).toThrow();

    const withNewline = structuredClone(valid);
    withNewline.en!.summary = "Line one\nLine two";
    expect(() => validateDashboardDescription(withNewline)).toThrow("single-line");

    const tooLong = structuredClone(valid);
    tooLong.en!.summary = "x".repeat(DESCRIPTION_SUMMARY_MAX_LENGTH + 1);
    expect(() => validateDashboardDescription(tooLong)).toThrow();

    const tooFewHighlights = structuredClone(valid);
    tooFewHighlights.en!.highlights = ["Only one bullet point."];
    expect(() => validateDashboardDescription(tooFewHighlights)).toThrow();

    const extraKey = { ...valid, xx: valid.en };
    expect(() => validateDashboardDescription(extraKey)).toThrow();
  });

  it("rejects missing and orphan description files", async () => {
    const dir = await tempDir();
    await writeFile(join(dir, "alpha.json"), JSON.stringify(createSampleDescription()));

    await expect(loadDashboardDescriptions([{ id: "alpha" }, { id: "beta" }], dir)).rejects.toThrow(
      "Missing dashboard description file: registry/descriptions/beta.json",
    );

    await writeFile(join(dir, "orphan.json"), JSON.stringify(createSampleDescription()));
    await expect(loadDashboardDescriptions([{ id: "alpha" }], dir)).rejects.toThrow(
      "Orphan dashboard description file: orphan.json",
    );
  });
});
