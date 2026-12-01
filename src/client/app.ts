import { ForesightManager } from "js.foresight";
import { createPrefetcher } from "../prefetch.ts";
import { enableCopyButtons } from "./copy-buttons.ts";
import { bindPreviewTriggers } from "./preview-triggers.ts";

const disposeCopy = enableCopyButtons();
import.meta.hot?.dispose(disposeCopy);

const searchTrigger = document.querySelector<HTMLElement>("[data-command-search]");
if (searchTrigger) {
  const kbd = searchTrigger.querySelector<HTMLElement>("[data-command-search-kbd]");
  const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  if (kbd) kbd.textContent = isApple ? "⌘K" : "Ctrl K";

  let searchPromise: Promise<typeof import("./command-search.tsx")> | undefined;
  const loadSearch = () => (searchPromise ??= import("./command-search.tsx"));

  const warmSearch = () => {
    void loadSearch();
  };
  const onTriggerClick = (event: MouseEvent) => {
    event.preventDefault();
    void loadSearch().then(({ openCommandSearch }) => openCommandSearch(searchTrigger));
  };
  const onGlobalKeyDown = (event: KeyboardEvent) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      void loadSearch().then(({ toggleCommandSearch }) => toggleCommandSearch(searchTrigger));
    }
  };

  searchTrigger.addEventListener("pointerenter", warmSearch, { once: true });
  searchTrigger.addEventListener("focus", warmSearch, { once: true });
  searchTrigger.addEventListener("click", onTriggerClick);
  window.addEventListener("keydown", onGlobalKeyDown);
  import.meta.hot?.dispose(() => {
    searchTrigger.removeEventListener("pointerenter", warmSearch);
    searchTrigger.removeEventListener("focus", warmSearch);
    searchTrigger.removeEventListener("click", onTriggerClick);
    window.removeEventListener("keydown", onGlobalKeyDown);
  });
}

const catalogControlsReady = document.querySelector("[data-catalog-controls]")
  ? import("./catalog-controls.tsx").then(({ enableCatalogControls }) => enableCatalogControls())
  : Promise.resolve();

const foresight = ForesightManager.initialize({
  setDataAttributes: false,
  touchDeviceStrategy: "onTouchStart",
});

let prefetchExhausted = false;

function stopPrefetching() {
  prefetchExhausted = true;
  for (const element of foresight.registeredElements.keys()) {
    foresight.unregister(element);
  }
}

const prefetch = createPrefetcher(
  location.href,
  (url) => {
    if (HTMLScriptElement.supports?.("speculationrules")) {
      const rules = document.createElement("script");
      rules.type = "speculationrules";
      rules.textContent = JSON.stringify({ prefetch: [{ source: "list", urls: [url] }] });
      document.head.append(rules);
    } else {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = url;
      document.head.append(link);
    }
  },
  stopPrefetching,
);

function syncLinks(root: ParentNode, forceVisible = false) {
  if (prefetchExhausted) return;
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[data-prefetch]")) {
    if (link.hasAttribute("download") || (link.target && link.target !== "_self")) continue;
    const hiddenInMenu =
      !forceVisible && Boolean(link.closest('[hidden], [data-slot="menu-content"][data-closed]'));
    if (hiddenInMenu) {
      foresight.unregister(link);
    } else if (!foresight.registeredElements.has(link)) {
      foresight.register({ element: link, callback: () => prefetch(link.href) });
    }
  }
}

const languagePickerReady = document.querySelector("[data-language-picker]")
  ? import("./language-picker.tsx").then(({ enableLanguagePicker }) =>
      enableLanguagePicker((container, open) => {
        if (open) {
          syncLinks(container, true);
        } else {
          for (const link of container.querySelectorAll<HTMLAnchorElement>("a[data-prefetch]")) {
            foresight.unregister(link);
          }
        }
      }),
    )
  : Promise.resolve();

const modelContext = (document as Document & { modelContext?: { registerTool?: unknown } })
  .modelContext;
if (typeof modelContext?.registerTool === "function") {
  void Promise.all([catalogControlsReady, languagePickerReady]).then(() =>
    import("./webmcp.ts").then(({ enableWebMCP }) => enableWebMCP()),
  );
}

if (document.querySelector("[data-preview-gallery]")) {
  let lightboxPromise: Promise<typeof import("./preview-lightbox.tsx")> | undefined;
  const loadLightbox = () => (lightboxPromise ??= import("./preview-lightbox.tsx"));
  const unbindPreviews = bindPreviewTriggers(
    (trigger) => void loadLightbox().then(({ openPreviewTrigger }) => openPreviewTrigger(trigger)),
    () => void loadLightbox(),
  );
  import.meta.hot?.dispose(unbindPreviews);
}

syncLinks(document);
