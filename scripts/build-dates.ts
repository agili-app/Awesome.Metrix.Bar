import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import type { Manifest } from "../src/registry.ts";

const root = resolve(import.meta.dirname, "..");
const maxBuffer = 16 * 1024 * 1024;

function runGit(args: string[], cwd: string): string | undefined {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

export function buildPublishedDates(
  ids: readonly string[],
  options?: { cwd?: string; file?: string },
): Manifest["dashboardPublishedAt"] {
  if (ids.length === 0) return {};
  const cwd = options?.cwd ?? root;
  const file = options?.file ?? "registry/sources.json";
  // Skip shallow clones so older dashboards are never backdated to the clone boundary.
  const shallow = runGit(["rev-parse", "--is-shallow-repository"], cwd)?.trim();
  if (shallow !== "false") return {};

  const log = runGit(["log", "--first-parent", "--reverse", "--format=%H %cI", "--", file], cwd);
  if (!log) return {};

  const remaining = new Set(ids);
  const dates: Record<string, string> = {};

  for (const line of log.split("\n")) {
    if (remaining.size === 0) break;
    const space = line.indexOf(" ");
    if (space === -1) continue;
    const sha = line.slice(0, space).trim();
    const rawDate = line.slice(space + 1).trim();
    const parsedTime = Date.parse(rawDate);
    if (!sha || Number.isNaN(parsedTime)) continue;

    const blob = runGit(["show", `${sha}:${file}`], cwd);
    if (!blob) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(blob);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || !("dashboards" in parsed)) continue;
    const { dashboards } = parsed as { dashboards?: unknown };
    if (!Array.isArray(dashboards)) continue;

    const iso = new Date(parsedTime).toISOString();
    for (const entry of dashboards) {
      if (!entry || typeof entry !== "object" || !("id" in entry)) continue;
      const { id } = entry as { id?: unknown };
      if (typeof id === "string" && remaining.has(id)) {
        dates[id] = iso;
        remaining.delete(id);
      }
    }
  }

  return Object.fromEntries(Object.entries(dates).sort(([a], [b]) => a.localeCompare(b)));
}
