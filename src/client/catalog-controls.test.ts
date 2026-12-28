import { createAgent, type AgentComponent } from "@ui-sdk/react/agent";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import manifest from "../../.generated/manifest.json";
import { sortedDashboards } from "../catalog.ts";
import { CATALOG_SEARCH_EVENT } from "../catalog-controls.ts";
import type { Manifest } from "../registry.ts";
import { buildSearchDocuments } from "../search.ts";
import { Home } from "../views/home.tsx";
import { enableCatalogControls } from "./catalog-controls.tsx";
import { enableWebMCP } from "./webmcp.ts";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const agent = createAgent();

function installJsdomStubs() {
  globalThis.__UI_SDK_STRICT__ = true;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const style = document.createElement("style");
  style.dataset.testPopover = "";
  style.textContent = "[popover] { display: block !important }";
  document.head.append(style);
}

function visibleCardIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>("[data-catalog-grid] > .dashboard-card")]
    .filter((card) => !card.hidden)
    .map((card) => card.dataset.dashboardId!);
}

function allCardIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>("[data-catalog-grid] > .dashboard-card")].map(
    (card) => card.dataset.dashboardId!,
  );
}

function customStarsManifest(): Manifest {
  const copy: Manifest = structuredClone(manifest);
  const sample = copy.registry.dashboards.slice(0, 6).map((dashboard) => ({ ...dashboard }));
  sample[0]!.id = "alpha";
  sample[0]!.name = "Alpha";
  sample[0]!.category = "ai";
  sample[1]!.id = "beta";
  sample[1]!.name = "Beta";
  sample[1]!.category = "ai";
  sample[2]!.id = "gamma";
  sample[2]!.name = "Gamma";
  sample[2]!.category = "analytics";
  sample[3]!.id = "delta";
  sample[3]!.name = "Delta";
  sample[3]!.category = "ai";
  sample[4]!.id = "epsilon";
  sample[4]!.name = "Epsilon";
  sample[4]!.category = "analytics";
  sample[5]!.id = "zeta";
  sample[5]!.name = "Zeta";
  sample[5]!.category = "ai";

  copy.registry.dashboards = sample;
  copy.dashboardRepositories = {
    alpha: "owner/shared",
    beta: "owner/shared",
    gamma: "owner/solo",
    delta: "owner/zero",
    epsilon: "owner/high",
    zeta: "owner/unknown",
  };
  copy.projectStars = {
    "owner/shared": 10,
    "owner/solo": 8,
    "owner/zero": 0,
    "owner/high": 20,
    "owner/unknown": null,
  };
  return copy;
}

describe("catalog controls", () => {
  beforeEach(() => {
    installJsdomStubs();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    document.body.innerHTML = "";
    document.head.querySelector("[data-test-popover]")?.remove();
    window.history.replaceState(null, "", "/");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("filters by single category, switches star sorts, updates counts and syncs URL params", async () => {
    const errors = vi.spyOn(console, "error");
    const custom = customStarsManifest();
    document.body.innerHTML = renderToString(createElement(Home, { manifest: custom }));

    let dispose!: () => void;
    await act(async () => {
      dispose = enableCatalogControls();
    });

    try {
      expect(visibleCardIds()).toEqual(["epsilon", "gamma", "alpha", "beta", "delta", "zeta"]);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("6 dashboards");

      const aiButton = [
        ...document.querySelectorAll<HTMLButtonElement>('[data-slot="toggle"]'),
      ].find((button) => button.textContent?.startsWith("ai"))!;
      await act(async () => {
        aiButton.click();
      });
      expect(aiButton.getAttribute("aria-pressed")).toBe("true");
      expect(visibleCardIds()).toEqual(["alpha", "beta", "delta", "zeta"]);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("4 dashboards");
      expect(window.location.search).toBe("?category=ai");

      await act(async () => {
        aiButton.click();
      });
      expect(aiButton.getAttribute("aria-pressed")).toBe("true");
      expect(visibleCardIds()).toEqual(["alpha", "beta", "delta", "zeta"]);

      const trigger = document.querySelector<HTMLButtonElement>('[data-slot="select-trigger"]')!;
      await act(async () => {
        trigger.click();
      });
      const highToLow = [
        ...document.querySelectorAll<HTMLElement>('[data-slot="select-item"]'),
      ].find((item) => item.textContent?.includes("Stars: High to low"))!;
      await act(async () => {
        highToLow.click();
      });
      expect(window.location.search).toBe("?category=ai&sort=stars-desc");
      expect(allCardIds()).toEqual(["epsilon", "alpha", "beta", "gamma", "delta", "zeta"]);
      expect(visibleCardIds()).toEqual(["alpha", "beta", "delta", "zeta"]);

      const allButton = document.querySelector<HTMLButtonElement>('[data-slot="toggle"]')!;
      await act(async () => {
        allButton.click();
      });
      expect(visibleCardIds()).toEqual(["epsilon", "alpha", "beta", "gamma", "delta", "zeta"]);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("6 dashboards");
      expect(window.location.search).toBe("?sort=stars-desc");

      await act(async () => {
        trigger.click();
      });
      const lowToHigh = [
        ...document.querySelectorAll<HTMLElement>('[data-slot="select-item"]'),
      ].find((item) => item.textContent?.includes("Stars: Low to high"))!;
      await act(async () => {
        lowToHigh.click();
      });
      expect(visibleCardIds()).toEqual(["delta", "gamma", "alpha", "beta", "epsilon", "zeta"]);
      expect(window.location.search).toBe("?sort=stars-asc");
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("restores state from URL parameters on mount and updates on popstate", async () => {
    const errors = vi.spyOn(console, "error");
    window.history.replaceState(null, "", "/zh-Hans?category=analytics&sort=stars-asc");
    document.body.innerHTML = renderToString(createElement(Home, { manifest, locale: "zh-Hans" }));

    let dispose!: () => void;
    await act(async () => {
      dispose = enableCatalogControls();
    });

    try {
      const typedManifest: Manifest = manifest;
      const starsOf = (id: string) => {
        const repo = typedManifest.dashboardRepositories[id];
        return repo ? (typedManifest.projectStars[repo] ?? null) : null;
      };
      const expectedAnalytics = sortedDashboards(manifest)
        .filter((dashboard) => dashboard.category === "analytics")
        .toSorted((a, b) => {
          const sa = starsOf(a.id);
          const sb = starsOf(b.id);
          if (sa === null && sb === null) return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
          if (sa === null) return 1;
          if (sb === null) return -1;
          return sa - sb || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        })
        .map((dashboard) => dashboard.id);
      expect(visibleCardIds()).toEqual(expectedAnalytics);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe(
        `${expectedAnalytics.length} 个看板`,
      );

      window.history.replaceState(null, "", "/zh-Hans");
      await act(async () => {
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(visibleCardIds()).toEqual(sortedDashboards(manifest).map(({ id }) => id));
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe(
        `${manifest.registry.dashboards.length} 个看板`,
      );
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("searches full-text with FlexSearch, ranks by relevance, updates category counts dynamically, and handles empty states", async () => {
    const errors = vi.spyOn(console, "error");
    const custom = customStarsManifest();
    custom.registry.dashboards[0]!.name = "Alpha Helper";
    custom.registry.dashboards[0]!.description = "General dashboard.";
    custom.registry.dashboards[0]!.docs = "Mentions crypto in setup docs.";
    custom.registry.dashboards[1]!.name = "Crypto Tracker";
    custom.registry.dashboards[1]!.description = "Live crypto prices.";
    custom.registry.dashboards[1]!.docs = "Setup notes.";
    custom.registry.dashboards[2]!.name = "Gamma Analytics";
    custom.registry.dashboards[2]!.description = "Tracks crypto metrics.";
    custom.registry.dashboards[2]!.docs = "Analytics guide.";
    custom.registry.dashboards[3]!.name = "Delta";
    custom.registry.dashboards[3]!.description = "Unrelated tool.";
    custom.registry.dashboards[3]!.docs = "Nothing relevant.";
    custom.registry.dashboards[4]!.name = "Epsilon";
    custom.registry.dashboards[4]!.description = "High star unrelated tool.";
    custom.registry.dashboards[4]!.docs = "Nothing relevant.";
    custom.registry.dashboards[5]!.name = "Zeta";
    custom.registry.dashboards[5]!.description = "Another unrelated tool.";
    custom.registry.dashboards[5]!.docs = "Nothing relevant.";

    document.body.innerHTML = renderToString(createElement(Home, { manifest: custom }));
    const documents = buildSearchDocuments(custom);

    let dispose!: () => void;
    await act(async () => {
      dispose = enableCatalogControls({ documents });
    });

    const toggleCounts = () =>
      Object.fromEntries(
        [...document.querySelectorAll<HTMLButtonElement>('[data-slot="toggle"]')].map((button) => {
          const spans = button.querySelectorAll("span");
          return [spans[0]!.textContent!, Number(spans[1]!.textContent!)];
        }),
      );

    const setSearch = (value: string) => {
      const input = document.querySelector<HTMLInputElement>(
        '[data-catalog-controls] input[type="search"]',
      )!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };

    try {
      expect(toggleCounts()).toEqual({ All: 6, ai: 4, analytics: 2 });

      // Typing a query sorts by relevance and updates EVERY category toggle count dynamically.
      await act(async () => {
        setSearch("crypto");
      });
      expect(visibleCardIds()).toEqual(["beta", "gamma", "alpha"]);
      expect(toggleCounts()).toEqual({ All: 3, ai: 2, analytics: 1 });
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("3 dashboards");
      expect(window.location.search).toBe("?q=crypto");
      expect(
        document.querySelector<HTMLElement>('[data-slot="select-trigger"]')?.textContent,
      ).toContain("Relevance");

      // Intersecting with a category preserves relevance order and updates header count cleanly.
      const analyticsButton = [
        ...document.querySelectorAll<HTMLButtonElement>('[data-slot="toggle"]'),
      ].find((button) => button.textContent?.startsWith("analytics"))!;
      await act(async () => {
        analyticsButton.click();
      });
      expect(visibleCardIds()).toEqual(["gamma"]);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("1 dashboard");
      expect(window.location.search).toBe("?q=crypto&category=analytics");
      // Category pill counts still reflect search matches across all categories.
      expect(toggleCounts()).toEqual({ All: 3, ai: 2, analytics: 1 });

      // Empty state appears when nothing matches and Reset restores full catalog.
      await act(async () => {
        setSearch("unmatched-keyword-xyz");
      });
      expect(visibleCardIds()).toEqual([]);
      expect(toggleCounts()).toEqual({ All: 0, ai: 0, analytics: 0 });
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe("0 dashboards");
      const emptyBox = document.querySelector("[data-catalog-empty]")!;
      expect(emptyBox.textContent).toContain("No dashboards match your search.");

      const resetButton = emptyBox.querySelector<HTMLButtonElement>("button")!;
      await act(async () => {
        resetButton.click();
      });
      expect(visibleCardIds()).toEqual(["epsilon", "gamma", "alpha", "beta", "delta", "zeta"]);
      expect(toggleCounts()).toEqual({ All: 6, ai: 4, analytics: 2 });
      expect(window.location.search).toBe("");
      expect(
        document.querySelector<HTMLElement>('[data-slot="select-trigger"]')?.textContent,
      ).toContain("Default (weighted stars)");

      // External CMDK search event updates homepage catalog search in place.
      await act(async () => {
        window.dispatchEvent(
          new CustomEvent(CATALOG_SEARCH_EVENT, { detail: { query: "crypto" } }),
        );
      });
      expect(visibleCardIds()).toEqual(["beta", "gamma", "alpha"]);
      expect(window.location.search).toBe("?q=crypto");
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("exposes named Category and Sort controls to ui-sdk agents and WebMCP without breaking card actions", async () => {
    const errors = vi.spyOn(console, "error");
    const custom = customStarsManifest();
    document.body.innerHTML = renderToString(createElement(Home, { manifest: custom }));

    const tools = new Map<string, { execute: (input: object) => Promise<unknown> }>();
    Object.assign(document, {
      modelContext: {
        registerTool: async (
          tool: { name: string; execute: (input: object) => Promise<unknown> },
          { signal }: { signal: AbortSignal },
        ) => {
          tools.set(tool.name, tool);
          signal.addEventListener("abort", () => tools.delete(tool.name), { once: true });
        },
      },
    });

    let disposeControls!: () => void;
    let disposeWebMcp!: () => void;
    await act(async () => {
      disposeControls = enableCatalogControls();
      disposeWebMcp = enableWebMCP();
    });

    try {
      const components = agent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more");
      for (const entry of components) {
        expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
      }
      const labels = components.map((entry) => entry.label);
      expect(labels).toContain("Category");
      expect(labels).toContain("All");
      expect(labels).toContain("ai");
      expect(labels).toContain("analytics");
      expect(labels).toContain("Sort");
      expect(labels).toContain("Add registry");

      const sortEntry = components.find((entry) => entry.label === "Sort")!;
      expect(sortEntry.items?.map((item) => item.label)).toEqual([
        "Default (weighted stars)",
        "Stars: High to low",
        "Stars: Low to high",
      ]);

      // The agent checks each change before starting the next step. React act batches both.
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
      const result = await agent.act({
        steps: [
          { ref: "Category", action: "setValue", args: [["ai"]] },
          { ref: "Sort", action: "setValue", args: ["Stars: Low to high"] },
        ],
      });
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
      expect(result.ok, result.error?.message).toBe(true);
      expect(visibleCardIds()).toEqual(["delta", "alpha", "beta", "zeta"]);
      expect(window.location.search).toBe("?category=ai&sort=stars-asc");

      const clicks: string[] = [];
      const onClick = (event: MouseEvent) => {
        event.preventDefault();
        const anchor = (event.target as Element).closest("a");
        if (anchor) clicks.push(anchor.getAttribute("href")!);
      };
      document.addEventListener("click", onClick);
      try {
        const installResult = await act(async () =>
          agent.act({
            steps: [{ ref: "Install Delta in Metrix.Bar", action: "press" }],
          }),
        );
        expect(installResult.ok, installResult.error?.message).toBe(true);
        expect(clicks[0]).toContain("metrixbar://install/delta");
      } finally {
        document.removeEventListener("click", onClick);
      }

      const webMcpSnapshot = (await tools.get("snapshot")!.execute({})) as AgentComponent[];
      expect(webMcpSnapshot.map(({ label }) => label)).toEqual(
        expect.arrayContaining(["Category", "Sort", "Add registry"]),
      );
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        disposeWebMcp();
        disposeControls();
      });
    }
  });
});
