import { describe, expect, it } from "vite-plus/test";
import sources from "../registry/sources.json";
import { validateSources } from "../scripts/config.ts";
import { parseBaselineSources, verifyHistory } from "../scripts/verify-history.ts";

function baseline() {
  return validateSources({
    ...sources,
    dashboards: [
      {
        ...sources.dashboards[0]!,
        path: "legacy/dashboard.bar",
        release: {
          version: "2.0.0",
          commit: "b".repeat(40),
          sha256: "b".repeat(64),
          icon: {
            url: "https://example.com/icon.png",
            sha256: "c".repeat(64),
            contentType: "image/png",
          },
        },
      },
    ],
  });
}

describe("published dashboard history", () => {
  it("allows unchanged releases, new dashboards, and forward version bumps", () => {
    const previous = baseline();
    const current = baseline();
    expect(() => verifyHistory(previous, current)).not.toThrow();
    current.dashboards[0]!.release = {
      version: "3.0.0",
      commit: "c".repeat(40),
      sha256: "c".repeat(64),
    };
    current.dashboards.push({ ...baseline().dashboards[0]!, id: "new-dashboard" });
    expect(() => verifyHistory(previous, validateSources(current))).not.toThrow();
  });

  it("allows removing a published dashboard", () => {
    const current = baseline();
    current.dashboards = [];
    expect(() => verifyHistory(baseline(), validateSources(current))).not.toThrow();
  });

  it("allows path or repository migrations alongside an identical or newer release", () => {
    const current = baseline();
    current.dashboards[0]!.path = "new/dashboard.bar";
    current.dashboards[0]!.repository = "new/repository";
    current.dashboards[0]!.release = {
      version: "3.0.0",
      commit: "c".repeat(40),
      sha256: "c".repeat(64),
    };
    expect(() => verifyHistory(baseline(), validateSources(current))).not.toThrow();
  });

  it("rejects version rollback or changing bytes/icon at the same version", () => {
    const rollback = baseline();
    rollback.dashboards[0]!.release = {
      version: "1.9.0",
      commit: "c".repeat(40),
      sha256: "c".repeat(64),
    };
    expect(() => verifyHistory(baseline(), validateSources(rollback))).toThrow("Version rollback");

    const tampered = baseline();
    tampered.dashboards[0]!.release.sha256 = "d".repeat(64);
    expect(() => verifyHistory(baseline(), validateSources(tampered))).toThrow(
      "Same version has different bytes",
    );

    const iconTampered = baseline();
    iconTampered.dashboards[0]!.release.icon!.sha256 = "d".repeat(64);
    expect(() => verifyHistory(baseline(), validateSources(iconTampered))).toThrow(
      "Published release icon changed without a version bump",
    );
  });

  it("allows moving commit when version, bytes, and icon remain identical", () => {
    const current = baseline();
    current.dashboards[0]!.release.commit = "d".repeat(40);
    expect(() => verifyHistory(baseline(), validateSources(current))).not.toThrow();
  });

  it.each(["id", "origin"] as const)("rejects changing the published registry %s", (field) => {
    const current = baseline();
    current.registry[field] = field === "id" ? "new-registry" : "https://new.example";
    expect(() => verifyHistory(baseline(), validateSources(current))).toThrow(/Published registry/);
  });

  it("preserves published addedAt timestamps", () => {
    const changed = baseline();
    changed.dashboards[0]!.addedAt = "2026-12-01T00:00:00Z";
    expect(() => verifyHistory(baseline(), validateSources(changed))).toThrow(
      "Published dashboard addedAt changed",
    );

    const sameInstant = baseline();
    sameInstant.dashboards[0]!.addedAt = "2026-11-09T21:50:41+08:00";
    expect(() => verifyHistory(baseline(), validateSources(sameInstant))).not.toThrow();
  });

  it("normalizes legacy multi-release baselines during migration", () => {
    const current = baseline();
    const { release, ...rest } = current.dashboards[0]!;
    const legacy = {
      ...current,
      dashboards: [
        {
          ...rest,
          releases: [
            { version: "1.0.0", commit: "a".repeat(40), sha256: "a".repeat(64), path: "old.bar" },
            { ...release, repository: "old-owner/repo" },
          ],
        },
      ],
    };
    const normalized = parseBaselineSources(legacy);
    expect(normalized.dashboards[0]!.release).toEqual(release);
    expect(() => verifyHistory(normalized, current)).not.toThrow();
  });
});
