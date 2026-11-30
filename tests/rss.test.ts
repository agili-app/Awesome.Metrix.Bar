import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { load } from "cheerio";
import { parseRssFeed } from "feedsmith";
import { describe, expect, it } from "vite-plus/test";
import generated from "../.generated/manifest.json";
import { buildPublishedDates } from "../scripts/build-dates.ts";
import { dashboardPreviews } from "../src/catalog.ts";
import { dashboardPath } from "../src/i18n.ts";
import { RSS_PATH, siteURL, type Manifest } from "../src/registry.ts";
import { buildRssFeed, RSS_DESCRIPTION, rssDashboards } from "../src/rss.ts";

const manifest: Manifest = generated;

function runGit(args: string[], cwd: string, env?: Record<string, string>) {
  execFileSync("git", args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      ...env,
    },
    stdio: "ignore",
  });
}

describe("RSS feed generation", () => {
  it("builds a valid, deterministic RSS 2.0 feed for new dashboards", () => {
    const xml = buildRssFeed(manifest);
    expect(xml).toBe(buildRssFeed(manifest));
    expect(xml.startsWith("<?xml ")).toBe(true);

    const feed = parseRssFeed(xml);
    expect(feed.title).toBe(manifest.registry.name);
    expect(feed.link).toBe(siteURL(manifest, "/"));
    expect(feed.description).toBe(RSS_DESCRIPTION);
    expect(feed.language).toBe("en");
    expect(feed.atom?.links).toContainEqual({
      href: siteURL(manifest, RSS_PATH),
      rel: "self",
      type: "application/rss+xml",
    });

    const ordered = rssDashboards(manifest);
    expect(feed.items).toHaveLength(ordered.length);
    expect(feed.items?.map((item) => item.link)).toEqual(
      ordered.map(({ id }) => siteURL(manifest, dashboardPath(id))),
    );
    expect(feed.items?.map((item) => item.guid)).toEqual(
      ordered.map(({ id }) => ({ value: siteURL(manifest, dashboardPath(id)), isPermaLink: true })),
    );

    const newestDate = manifest.dashboardPublishedAt[ordered[0]!.id];
    if (newestDate) {
      expect(Date.parse(feed.lastBuildDate!)).toBe(Date.parse(newestDate));
    }

    for (const [index, dashboard] of ordered.entries()) {
      const item = feed.items![index]!;
      expect(item.authors).toBeUndefined();
      if (dashboard.author) {
        expect(item.dc?.creators).toEqual([dashboard.author]);
      } else {
        expect(item.dc?.creators).toBeUndefined();
      }
      if (dashboard.category) {
        expect(item.categories).toEqual([{ name: dashboard.category }]);
      }
      const preview = dashboardPreviews(dashboard, manifest)[0];
      if (preview) {
        expect(item.media?.contents).toEqual([
          {
            url: siteURL(manifest, preview.path),
            type: preview.contentType,
            medium: "image",
            width: preview.width,
            height: preview.height,
          },
        ]);
      } else {
        expect(item.media).toBeUndefined();
      }
      expect(item.content?.encoded).toContain(siteURL(manifest, dashboardPath(dashboard.id)));
    }
  });

  it("orders by publish date descending, preserves catalog tie order, and degrades cleanly without dates", () => {
    const base = manifest.registry.dashboards[0]!;
    const custom: Manifest = {
      ...structuredClone(manifest),
      registry: {
        ...manifest.registry,
        dashboards: [
          { ...base, id: "tied-high-stars", name: "Duplicate" },
          { ...base, id: "undated", name: "Undated" },
          { ...base, id: "tied-low-stars", name: "Duplicate" },
          { ...base, id: "newest", name: "Newest" },
        ],
      },
      dashboardPublishedAt: {
        "tied-high-stars": "2026-11-29T10:00:00.000Z",
        "tied-low-stars": "2026-11-29T10:00:00.000Z",
        newest: "2026-11-30T12:00:00.000Z",
      },
    };
    const feed = parseRssFeed(buildRssFeed(custom));
    expect(feed.items?.map((item) => item.title)).toEqual([
      "Newest",
      "Duplicate (tied-high-stars)",
      "Duplicate (tied-low-stars)",
      "Undated",
    ]);
    expect(Date.parse(feed.lastBuildDate!)).toBe(Date.parse("2026-11-30T12:00:00.000Z"));
    expect(feed.items?.at(-1)?.pubDate).toBeUndefined();

    custom.dashboardPublishedAt = {};
    const undated = parseRssFeed(buildRssFeed(custom));
    expect(undated.lastBuildDate).toBeUndefined();
    expect(undated.items?.every((item) => item.pubDate === undefined)).toBe(true);
    expect(undated.items?.map((item) => item.link)).toEqual(
      custom.registry.dashboards.map(({ id }) => siteURL(custom, dashboardPath(id))),
    );
  });

  it("escapes untrusted metadata and rejects unsafe homepage schemes in HTML content", () => {
    const custom = structuredClone(manifest);
    const dashboard = {
      ...custom.registry.dashboards[0]!,
      id: "untrusted",
      name: '<script>alert("name")</script>',
      author: '<img src=x onerror="alert(1)">',
      description: "<strong>Summary & notes</strong>",
      docs: '<script>alert("docs")</script>\n\nSecond paragraph',
      homepage: "javascript:alert(1)",
    };
    custom.registry.dashboards = [dashboard];
    custom.dashboardPublishedAt = {};

    const feed = parseRssFeed(buildRssFeed(custom));
    const item = feed.items![0]!;
    expect(item.title).toBe(dashboard.name);
    expect(item.description).toBe(dashboard.description);
    const html = item.content!.encoded!;
    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&lt;script&gt;");
    const dom = load(html);
    expect(dom("script")).toHaveLength(0);
    expect(dom("a").filter((_, el) => dom(el).text() === "Homepage")).toHaveLength(0);
    expect(dom("p").text()).toContain("Second paragraph");
  });
});

describe("git publish dates", () => {
  it("records the first listing commit date per dashboard and ignores later version updates", async () => {
    const dir = await mkdtemp(join(tmpdir(), "metrix-rss-git-"));
    const cloneDir = await mkdtemp(join(tmpdir(), "metrix-rss-shallow-"));
    try {
      expect(buildPublishedDates(["alpha"], { cwd: dir })).toEqual({});

      runGit(["init", "-b", "main"], dir);
      await mkdir(join(dir, "registry"), { recursive: true });
      const file = join(dir, "registry/sources.json");

      await writeFile(
        file,
        JSON.stringify({ dashboards: [{ id: "alpha", releases: [{ version: "1.0.0" }] }] }),
      );
      runGit(["add", "registry/sources.json"], dir);
      runGit(["commit", "-m", "add alpha"], dir, {
        GIT_AUTHOR_DATE: "2026-11-10T08:00:00Z",
        GIT_COMMITTER_DATE: "2026-11-10T08:00:00Z",
      });

      await writeFile(
        file,
        JSON.stringify({
          dashboards: [
            { id: "alpha", releases: [{ version: "1.0.0" }, { version: "1.1.0" }] },
            { id: "beta", releases: [{ version: "1.0.0" }] },
          ],
        }),
      );
      runGit(["add", "registry/sources.json"], dir);
      runGit(["commit", "-m", "update alpha and add beta"], dir, {
        GIT_AUTHOR_DATE: "2026-11-12T15:30:00Z",
        GIT_COMMITTER_DATE: "2026-11-12T15:30:00Z",
      });

      expect(buildPublishedDates(["alpha", "beta", "uncommitted"], { cwd: dir })).toEqual({
        alpha: "2026-11-10T08:00:00.000Z",
        beta: "2026-11-12T15:30:00.000Z",
      });

      runGit(["clone", "--depth", "1", `file://${dir}`, cloneDir], tmpdir());
      expect(buildPublishedDates(["alpha", "beta"], { cwd: cloneDir })).toEqual({});
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(cloneDir, { recursive: true, force: true });
    }
  });
});
