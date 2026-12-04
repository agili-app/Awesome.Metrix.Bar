import { createAgent } from "@ui-sdk/react/agent";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import manifest from "../../.generated/manifest.json";
import { CATALOG_SEARCH_EVENT } from "../catalog-controls.ts";
import { buildSearchDocuments } from "../search.ts";
import { DashboardDetail } from "../views/detail.tsx";
import { Home } from "../views/home.tsx";
import { enableCommandSearch } from "./command-search.tsx";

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
}

function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("global CMDK command search", () => {
  beforeEach(() => {
    installJsdomStubs();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens via trigger or Cmd/Ctrl+K, ranks full-text results by relevance, and handles Chinese + empty states", async () => {
    const errors = vi.spyOn(console, "error");
    document.body.innerHTML = renderToString(createElement(Home, { manifest }));
    const dispose = enableCommandSearch({ documents: buildSearchDocuments(manifest) });

    try {
      expect(document.querySelector("[data-testid=command-search]")).toBeNull();

      // Open with Cmd+K
      await act(async () => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "k",
            metaKey: true,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      const dialog = () => document.querySelector("[data-testid=command-search]");
      expect(dialog()).not.toBeNull();
      const input = () => dialog()!.querySelector<HTMLInputElement>('[data-slot="command-input"]')!;
      expect(input()).not.toBeNull();

      // Named controls for ui-sdk agent accessibility
      const components = agent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more");
      for (const entry of components) {
        expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
      }

      // Search English keyword and verify relevance ranking
      await act(async () => {
        setInputValue(input(), "stock");
      });
      const stockLinks = [
        ...dialog()!.querySelectorAll<HTMLAnchorElement>('[data-slot="command-item"]'),
      ];
      expect(stockLinks[0]?.getAttribute("href")).toBe("/dashboards/stock-board");
      expect(stockLinks.map((el) => el.getAttribute("href"))).toContain("/dashboards/pulse");

      // Search Chinese docs term and verify docs snippet is shown
      await act(async () => {
        setInputValue(input(), "腾讯");
      });
      const tencentItems = [
        ...dialog()!.querySelectorAll<HTMLAnchorElement>('[data-slot="command-item"]'),
      ];
      const pulseItem = tencentItems.find((el) => el.getAttribute("href") === "/dashboards/pulse");
      expect(pulseItem).toBeDefined();
      expect(pulseItem!.textContent).toContain("腾讯");

      // Dispatch catalog filter action on homepage
      const dispatched: string[] = [];
      const onSearch = (event: Event) => {
        dispatched.push((event as CustomEvent<{ query: string }>).detail.query);
      };
      window.addEventListener(CATALOG_SEARCH_EVENT, onSearch);
      try {
        const filterItem = [
          ...dialog()!.querySelectorAll<HTMLElement>('[data-slot="command-item"]'),
        ].find((el) => el.textContent?.includes("Filter catalog"))!;
        expect(filterItem).toBeDefined();
        await act(async () => {
          filterItem.click();
        });
        expect(dispatched).toEqual(["腾讯"]);
        expect(dialog()).toBeNull();
      } finally {
        window.removeEventListener(CATALOG_SEARCH_EVENT, onSearch);
      }

      // Reopen via header trigger button and test empty state
      const trigger = document.querySelector<HTMLButtonElement>("[data-command-search]")!;
      await act(async () => {
        trigger.click();
      });
      expect(dialog()).not.toBeNull();
      await act(async () => {
        setInputValue(input(), "zzzz-no-such-dashboard");
      });
      expect(dialog()!.querySelector('[data-slot="command-empty"]')?.textContent).toContain(
        "No dashboards match your search.",
      );

      // Toggle closed with Ctrl+K
      await act(async () => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "k",
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(dialog()).toBeNull();
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("works globally on localized detail pages and keeps content mounted during exit animation", async () => {
    const errors = vi.spyOn(console, "error");
    vi.useFakeTimers();
    const resolvers: (() => void)[] = [];
    Element.prototype.getAnimations = function () {
      if (this.hasAttribute("data-ending-style")) {
        return [
          {
            playState: "running",
            playbackRate: 1,
            currentTime: 0,
            effect: {
              getComputedTiming: () => ({
                delay: 0,
                endDelay: 0,
                iterations: 1,
                duration: 200,
                activeDuration: 200,
                endTime: 200,
                localTime: 0,
                progress: 0,
              }),
            },
            finished: new Promise<void>((resolve) => {
              resolvers.push(resolve);
            }),
          } as unknown as Animation,
        ];
      }
      return [];
    };

    const beszel = manifest.registry.dashboards.find(({ id }) => id === "beszel")!;
    document.body.innerHTML = renderToString(
      createElement(DashboardDetail, { dashboard: beszel, manifest, locale: "zh-Hans" }),
    );
    const dispose = enableCommandSearch({ documents: buildSearchDocuments(manifest) });

    try {
      const trigger = document.querySelector<HTMLButtonElement>("[data-command-search]")!;
      await act(async () => {
        trigger.click();
      });
      const dialog = () => document.querySelector("[data-testid=command-search]");
      const input = dialog()!.querySelector<HTMLInputElement>('[data-slot="command-input"]')!;
      await act(async () => {
        setInputValue(input, "黄历");
      });

      const items = [
        ...dialog()!.querySelectorAll<HTMLAnchorElement>('[data-slot="command-item"]'),
      ];
      expect(items[0]?.getAttribute("href")).toBe("/zh-Hans/dashboards/tungshing");
      expect(items[1]?.getAttribute("href")).toBe("/zh-Hans?q=%E9%BB%84%E5%8E%86#dashboards");

      // Closing keeps dialog content intact while ending animation runs.
      await act(async () => {
        dialog()!.querySelector<HTMLButtonElement>('button[aria-label="关闭搜索"]')!.click();
      });
      expect(dialog()).not.toBeNull();
      expect(dialog()!.hasAttribute("data-ending-style")).toBe(true);
      expect(dialog()!.querySelectorAll('[data-slot="command-item"]').length).toBeGreaterThan(0);

      await act(async () => {
        for (const resolve of resolvers) resolve();
        await Promise.resolve();
      });
      expect(dialog()).toBeNull();
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });
});
