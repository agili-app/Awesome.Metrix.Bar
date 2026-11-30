import { createElement, act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import manifest from "../../.generated/manifest.json";
import { DashboardDetail } from "../views/detail.tsx";
import { Home } from "../views/home.tsx";
import { enablePreviewLightbox } from "./preview-lightbox.tsx";
import { bindPreviewTriggers } from "./preview-triggers.ts";

describe("preview lightbox", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens on preview click, supports button, thumbnail, keyboard navigation, and closes cleanly", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Element.prototype.getAnimations = () => [];
    const beszel = manifest.registry.dashboards.find(({ id }) => id === "beszel")!;
    document.body.innerHTML = renderToString(
      createElement(DashboardDetail, { dashboard: beszel, manifest, locale: "zh-Hans" }),
    );
    const dispose = enablePreviewLightbox();
    try {
      const triggers = document.querySelectorAll<HTMLAnchorElement>("a[data-preview-trigger]");
      expect(triggers).toHaveLength(4);

      // Modified click keeps native link navigation.
      const modified = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
      triggers[0]!.dispatchEvent(modified);
      expect(modified.defaultPrevented).toBe(false);
      expect(document.querySelector("[data-testid=preview-lightbox]")).toBeNull();

      // Plain click opens the clicked slide inside the lightbox.
      await act(async () => {
        triggers[1]!.click();
      });
      const dialog = () => document.querySelector("[data-testid=preview-lightbox]")!;
      expect(dialog()).not.toBeNull();
      expect(dialog().textContent).toContain("Beszel");
      expect(dialog().textContent).toContain("2 / 4");
      expect(dialog().querySelector("img")!.getAttribute("src")).toBe(
        manifest.dashboardPreviews.beszel[1]!.locales!["zh-Hans"]!.path,
      );

      // Next button advances and wraps around.
      await act(async () => {
        dialog().querySelector<HTMLButtonElement>('button[aria-label="下一张预览"]')!.click();
      });
      expect(dialog().textContent).toContain("3 / 4");
      expect(
        dialog()
          .querySelector('source[media="(prefers-color-scheme: dark)"]')!
          .getAttribute("srcset"),
      ).toBe(manifest.dashboardPreviews.beszel[2]!.locales!["zh-Hans"]!.dark!.path);

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      });
      expect(dialog().textContent).toContain("4 / 4");

      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      });
      expect(dialog().textContent).toContain("1 / 4");

      // Previous key wraps to the last slide.
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
      });
      expect(dialog().textContent).toContain("4 / 4");

      // Thumbnail click selects directly.
      const thumbs = dialog().querySelectorAll<HTMLButtonElement>("footer button");
      expect(thumbs).toHaveLength(4);
      await act(async () => {
        thumbs[0]!.click();
      });
      expect(dialog().textContent).toContain("1 / 4");
      expect(thumbs[0]!.getAttribute("aria-current")).toBe("true");

      // Close button dismisses the dialog.
      await act(async () => {
        dialog().querySelector<HTMLButtonElement>('button[aria-label="关闭预览"]')!.click();
      });
      expect(document.querySelector("[data-testid=preview-lightbox]")).toBeNull();
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("opens the full dashboard gallery directly from a home catalog preview cover", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Element.prototype.getAnimations = () => [];
    document.body.innerHTML = renderToString(createElement(Home, { manifest }));
    const dispose = enablePreviewLightbox();
    try {
      const cover = document.querySelector<HTMLAnchorElement>(
        'a[data-preview-gallery="Beszel"][data-preview-trigger="0"]',
      )!;
      expect(cover).not.toBeNull();
      expect(cover.textContent).toContain("1 / 4");

      await act(async () => {
        cover.click();
      });
      const dialog = document.querySelector("[data-testid=preview-lightbox]")!;
      expect(dialog).not.toBeNull();
      expect(dialog.textContent).toContain("Beszel");
      expect(dialog.textContent).toContain("1 / 4");
      expect(dialog.querySelectorAll("footer button")).toHaveLength(4);
      expect(
        dialog
          .querySelector('source[media="(prefers-color-scheme: dark)"]')!
          .getAttribute("srcset"),
      ).toBe(manifest.dashboardPreviews.beszel[0]!.dark!.path);
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("links the full-size action to the dark asset when dark mode is preferred", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Element.prototype.getAnimations = () => [];
    const mediaQueryList = {
      matches: true,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => mediaQueryList),
    );
    document.body.innerHTML = renderToString(createElement(Home, { manifest }));
    const dispose = enablePreviewLightbox();
    try {
      const cover = document.querySelector<HTMLAnchorElement>(
        'a[data-preview-gallery="Beszel"][data-preview-trigger="0"]',
      )!;
      await act(async () => {
        cover.click();
      });
      const dialog = document.querySelector("[data-testid=preview-lightbox]")!;
      const fullSize = dialog.querySelector<HTMLAnchorElement>('header a[target="_blank"]')!;
      expect(fullSize.getAttribute("href")).toBe(manifest.dashboardPreviews.beszel[0]!.dark!.path);
    } finally {
      await act(async () => {
        dispose();
      });
    }
  });

  it("warms the lightbox chunk once on focus or pointer intent", () => {
    document.body.innerHTML = renderToString(createElement(Home, { manifest }));
    const onOpen = vi.fn();
    const onIntent = vi.fn();
    const unbind = bindPreviewTriggers(onOpen, onIntent);
    try {
      const cover = document.querySelector<HTMLAnchorElement>('a[data-preview-gallery="Beszel"]')!;
      cover.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      cover.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      expect(onIntent).toHaveBeenCalledTimes(1);
      expect(onOpen).not.toHaveBeenCalled();
    } finally {
      unbind();
    }
  });
});
