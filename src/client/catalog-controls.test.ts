import { createAgent, type AgentComponent } from "@ui-sdk/react/agent";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import manifest from "../../.generated/manifest.json";
import { sortedDashboards } from "../catalog.ts";
import type { Manifest } from "../registry.ts";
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
      expect(document.querySelector("[data-catalog-sort-description]")?.textContent).toBe(
        "Sorted by repository GitHub stars, highest first.",
      );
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
      expect(document.querySelector("[data-catalog-sort-description]")?.textContent).toBe(
        "Sorted by repository GitHub stars, lowest first.",
      );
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
      const expectedAnalytics = sortedDashboards(manifest)
        .filter((dashboard) => dashboard.category === "analytics")
        .map((dashboard) => dashboard.id)
        .toSorted();
      expect(visibleCardIds()).toEqual(expectedAnalytics);
      expect(document.querySelector("[data-catalog-count]")?.textContent).toBe(
        `${expectedAnalytics.length} 个看板`,
      );
      expect(document.querySelector("[data-catalog-sort-description]")?.textContent).toBe(
        "按仓库 GitHub Star 数从低到高排序。",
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

      const result = await act(async () =>
        agent.act({
          steps: [
            { ref: "Category", action: "setValue", args: [["ai"]] },
            { ref: "Sort", action: "setValue", args: ["Stars: Low to high"] },
          ],
        }),
      );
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
