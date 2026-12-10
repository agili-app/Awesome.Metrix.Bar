import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { isDeepStrictEqual } from "node:util";
import { compare } from "semver";
import sources from "../registry/sources.json" with { type: "json" };
import { assertReleaseTransition, validateSources } from "./config.ts";

/** Normalize historical git revisions that stored `releases[]` before switching to single `release`. */
export function parseBaselineSources(input: unknown): ReturnType<typeof validateSources> {
  if (typeof input === "object" && input !== null && "dashboards" in input) {
    const raw = input as { dashboards?: unknown };
    if (Array.isArray(raw.dashboards)) {
      const normalized = {
        ...input,
        dashboards: raw.dashboards.map((entry: unknown) => {
          if (
            typeof entry === "object" &&
            entry !== null &&
            "releases" in entry &&
            !("release" in entry)
          ) {
            const { releases, ...rest } = entry as Record<string, unknown>;
            if (Array.isArray(releases) && releases.length > 0) {
              const latest = releases.at(-1);
              if (typeof latest === "object" && latest !== null) {
                const {
                  repository: _r,
                  path: _p,
                  ...cleanRelease
                } = latest as Record<string, unknown>;
                return { ...rest, release: cleanRelease };
              }
            }
          }
          return entry;
        }),
      };
      return validateSources(normalized);
    }
  }
  return validateSources(input);
}

export function verifyHistory(
  previous: ReturnType<typeof validateSources>,
  current: ReturnType<typeof validateSources>,
): void {
  assert.equal(current.registry.id, previous.registry.id, "Published registry ID changed");
  assert.equal(
    current.registry.origin,
    previous.registry.origin,
    "Published registry origin changed",
  );
  for (const source of previous.dashboards) {
    const next = current.dashboards.find(({ id }) => id === source.id);
    if (!next) continue;
    assert.equal(
      Date.parse(next.addedAt),
      Date.parse(source.addedAt),
      `Published dashboard addedAt changed: ${source.id}`,
    );
    assertReleaseTransition(source.release, next.release);
    if (compare(next.release.version, source.release.version) === 0) {
      assert(
        isDeepStrictEqual(next.release.icon, source.release.icon),
        `Published release icon changed without a version bump: ${source.id}@${next.release.version}`,
      );
    }
  }
}

if (import.meta.main) {
  const args: string[] = process.argv.slice(2);
  const revision = args.find((value) => !value.startsWith("--"));
  assert(revision, "Provide a Git revision: vp run registry:history -- origin/main");
  if (/^0+$/.test(revision)) {
    console.log("No previous history on the first push.");
  } else {
    const previous: unknown = JSON.parse(
      execFileSync("git", ["show", `${revision}:registry/sources.json`], { encoding: "utf8" }),
    );
    verifyHistory(parseBaselineSources(previous), validateSources(sources));
    console.log(`Verified published dashboard history against ${revision}.`);
  }
}
