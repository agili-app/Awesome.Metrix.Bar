import { createAgent } from "@ui-sdk/react/agent";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import manifest from "../../.generated/manifest.json";
import { DashboardDetail } from "../views/detail.tsx";
import { Home } from "../views/home.tsx";
import { enableCopyButtons } from "./copy-buttons.ts";
import { enableLanguagePicker } from "./language-picker.tsx";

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

describe("language picker menu and copy buttons", () => {
  beforeEach(() => {
    installJsdomStubs();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("upgrades language picker to a ui-sdk Menu with Escape dismiss and prefetch toggle callback", async () => {
    const errors = vi.spyOn(console, "error");
    document.body.innerHTML = renderToString(createElement(Home, { manifest, locale: "en" }));
    const toggles: boolean[] = [];

    let dispose!: () => void;
    await act(async () => {
      dispose = enableLanguagePicker((_container, open) => {
        toggles.push(open);
      });
    });

    try {
      const trigger = document.querySelector<HTMLButtonElement>(
        '[data-language-picker] [data-slot="menu-trigger"]',
      )!;
      const content = document.querySelector<HTMLElement>(
        '[data-language-picker] [data-slot="menu-content"]',
      )!;
      expect(trigger).not.toBeNull();
      expect(content.hidden).toBe(true);

      await act(async () => {
        trigger.click();
      });
      expect(content.hidden).toBe(false);
      expect(toggles).toEqual([true]);

      const links = content.querySelectorAll<HTMLAnchorElement>("a[hreflang]");
      expect(links.length).toBeGreaterThanOrEqual(9);
      expect(content.querySelector('a[hreflang="zh-Hans"]')?.getAttribute("href")).toBe("/zh-Hans");

      const menuEntry = agent.snapshot().find((entry) => entry.component === "menu");
      expect(menuEntry?.label).toContain("Language");

      await act(async () => {
        content.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(content.hidden).toBe(true);
      expect(toggles).toEqual([true, false]);
      expect(errors).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("copies registry URL and SHA-256 with temporary Copied feedback and selects read-only input on click", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    document.body.innerHTML = renderToString(createElement(Home, { manifest }));
    const dispose = enableCopyButtons();

    try {
      const input = document.querySelector<HTMLInputElement>('input[name="registry-url"]')!;
      const selectSpy = vi.spyOn(input, "select");
      input.click();
      expect(selectSpy).toHaveBeenCalledTimes(1);

      const copyButton = document.querySelector<HTMLButtonElement>(
        `[data-copy-value="${manifest.registryURL}"]`,
      )!;
      expect(copyButton.textContent).toContain("Copy");

      copyButton.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(writeText).toHaveBeenCalledWith(manifest.registryURL);
      expect(copyButton.hasAttribute("data-copied")).toBe(true);
      expect(copyButton.textContent).toContain("Copied");

      await vi.advanceTimersByTimeAsync(2000);
      expect(copyButton.hasAttribute("data-copied")).toBe(false);
      expect(copyButton.textContent).toContain("Copy");

      // Detail page SHA-256 copy button
      const dashboard = manifest.registry.dashboards[0]!;
      document.body.innerHTML = renderToString(
        createElement(DashboardDetail, { dashboard, manifest, locale: "zh-Hans" }),
      );
      const shaButton = document.querySelector<HTMLButtonElement>(
        `[data-copy-value="${dashboard.sha256}"]`,
      )!;
      expect(shaButton.textContent).toContain("复制");
      shaButton.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(writeText).toHaveBeenCalledWith(dashboard.sha256);
      expect(shaButton.textContent).toContain("已复制");
    } finally {
      dispose();
    }
  });
});
