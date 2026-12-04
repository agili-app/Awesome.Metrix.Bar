import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import inlangSettings from "../project.inlang/settings.json" with { type: "json" };
import type { DashboardDescription, LocalizedDashboardDescriptions } from "../src/registry.ts";
import type { Source } from "./config.ts";

export const DESCRIPTION_LOCALES: readonly string[] = inlangSettings.locales;
export const DESCRIPTION_SUMMARY_MAX_LENGTH = 200;
export const DESCRIPTION_OVERVIEW_MAX_LENGTH = 600;
export const DESCRIPTION_HIGHLIGHT_MAX_LENGTH = 220;
export const DESCRIPTION_REQUIREMENTS_MAX_LENGTH = 260;
export const DESCRIPTION_MIN_HIGHLIGHTS = 2;
export const DESCRIPTION_MAX_HIGHLIGHTS = 5;

function singleLineText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !/[\r\n]/.test(value), "Description fields must be single-line plain text");
}

const descriptionEntry = z.strictObject({
  summary: singleLineText(10, DESCRIPTION_SUMMARY_MAX_LENGTH),
  overview: singleLineText(20, DESCRIPTION_OVERVIEW_MAX_LENGTH),
  highlights: z
    .array(singleLineText(5, DESCRIPTION_HIGHLIGHT_MAX_LENGTH))
    .min(DESCRIPTION_MIN_HIGHLIGHTS)
    .max(DESCRIPTION_MAX_HIGHLIGHTS),
  requirements: singleLineText(5, DESCRIPTION_REQUIREMENTS_MAX_LENGTH),
});

const localizedDescriptions = z.strictObject(
  Object.fromEntries(DESCRIPTION_LOCALES.map((locale) => [locale, descriptionEntry])) as Record<
    string,
    typeof descriptionEntry
  >,
);

export function validateDashboardDescription(input: unknown): LocalizedDashboardDescriptions {
  return localizedDescriptions.parse(input) as Record<string, DashboardDescription>;
}

export async function loadDashboardDescriptions(
  dashboards: readonly Pick<Source, "id">[],
  descriptionsDir: string,
): Promise<Record<string, LocalizedDashboardDescriptions>> {
  const entries = await readdir(descriptionsDir, { withFileTypes: true });
  const expectedFiles = new Set(dashboards.map(({ id }) => `${id}.json`));

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) {
      throw new Error(`Unexpected entry in descriptions directory: ${entry.name}`);
    }
    if (!expectedFiles.has(entry.name)) {
      throw new Error(`Orphan dashboard description file: ${entry.name}`);
    }
  }

  const results = await Promise.all(
    dashboards.map(async ({ id }) => {
      const filePath = join(descriptionsDir, `${id}.json`);
      let raw: string;
      try {
        raw = await readFile(filePath, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          throw new Error(`Missing dashboard description file: registry/descriptions/${id}.json`, {
            cause: error,
          });
        }
        throw error;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        throw new Error(
          `Invalid JSON in registry/descriptions/${id}.json: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
      try {
        return [id, validateDashboardDescription(parsed)] as const;
      } catch (error) {
        throw new Error(
          `Invalid dashboard description for ${id}: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
    }),
  );

  return Object.fromEntries(results.sort(([a], [b]) => a.localeCompare(b)));
}
