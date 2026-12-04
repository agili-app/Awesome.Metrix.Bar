import { Button } from "@ui-sdk/react/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  createCommandController,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { visuallyHidden } from "../../styled-system/patterns";
import { CATALOG_SEARCH_EVENT } from "../catalog-controls.ts";
import {
  commandCatalogFilterHref,
  commandDashboardHref,
  type CommandSearchData,
} from "../command-search.ts";
import {
  searchDocumentSummary,
  type SearchDocument,
  type SearchEngine,
  type SearchHit,
} from "../search.ts";
import { CloseIcon, SearchIcon } from "../views/icons.tsx";
import * as styles from "./command-search-styles.ts";
import { getSearchEngine } from "./search-engine.ts";

const FILTER_CATALOG_VALUE = "__filter_catalog__";

function parseCommandSearchData(raw: string | undefined): CommandSearchData | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as CommandSearchData).locale !== "string" ||
      typeof (parsed as CommandSearchData).homeHref !== "string" ||
      typeof (parsed as CommandSearchData).dashboardHrefPrefix !== "string" ||
      typeof (parsed as CommandSearchData).labels?.placeholder !== "string"
    ) {
      return undefined;
    }
    return parsed as CommandSearchData;
  } catch {
    return undefined;
  }
}

function CommandSearchDialog({
  open,
  data,
  engine,
  finalFocus,
  onClose,
}: {
  open: boolean;
  data: CommandSearchData;
  engine: SearchEngine;
  finalFocus: () => HTMLElement | null;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const controller = useMemo(() => createCommandController(), []);
  const trimmed = query.trim();

  const entries: readonly SearchHit[] = useMemo(() => {
    if (!trimmed) {
      return engine.documents.map((document) => ({ document, score: 0 }));
    }
    return engine.search(trimmed, data.locale);
  }, [engine, trimmed, data.locale]);

  const firstValue = entries[0]?.document.id ?? null;

  useEffect(() => {
    if (!open) return;
    // Highlight the top relevance match whenever the query or open state changes.
    controller.setValue(firstValue);
  }, [open, firstValue, controller, trimmed]);

  const hasLocalCatalog =
    typeof document !== "undefined" && Boolean(document.querySelector("[data-catalog-controls]"));
  const filterHref = commandCatalogFilterHref(data.homeHref, trimmed);
  const filterLabel = data.labels.filterCatalogTemplate.replace("{query}", trimmed);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        // Clear query only after the close transition finishes so content does not collapse mid-exit.
        if (!nextOpen) setQuery("");
      }}
    >
      <DialogBackdrop className={styles.backdropStyle} />
      <DialogContent
        className={styles.contentStyle}
        initialFocus={() => inputRef.current}
        finalFocus={finalFocus}
        data-testid="command-search"
      >
        <DialogTitle className={visuallyHidden()}>{data.labels.title}</DialogTitle>
        <Command
          controller={controller}
          filter={false}
          query={query}
          onQueryChange={setQuery}
          className={styles.commandStyle}
        >
          <div className={styles.inputRowStyle}>
            <span className={styles.inputIconStyle}>
              <SearchIcon size={18} />
            </span>
            <CommandInput
              ref={inputRef}
              type="search"
              aria-label={data.labels.title}
              placeholder={data.labels.placeholder}
              autoComplete="off"
              spellCheck={false}
              className={styles.inputStyle}
            />
            {query && (
              <Button
                aria-label={data.labels.clear}
                className={styles.clearButtonStyle}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <CloseIcon size={14} />
              </Button>
            )}
            <DialogClose className={styles.closeButtonStyle} aria-label={data.labels.close}>
              <span aria-hidden="true">ESC</span>
            </DialogClose>
          </div>

          <CommandEmpty className={styles.emptyStyle}>{data.labels.empty}</CommandEmpty>

          <CommandList className={styles.listStyle}>
            {entries.length > 0 && (
              <CommandGroup>
                <CommandGroupLabel>{data.labels.dashboards}</CommandGroupLabel>
                {entries.map(({ document: doc, snippet }) => {
                  const href = commandDashboardHref(data.dashboardHrefPrefix, doc.id);
                  const summary = snippet ?? searchDocumentSummary(doc, data.locale);
                  return (
                    <CommandItem
                      key={doc.id}
                      value={doc.id}
                      label={doc.name}
                      className={styles.itemStyle}
                      render={<a href={href} />}
                      onSelect={() => {
                        onClose();
                      }}
                    >
                      {doc.icon ? (
                        <img
                          src={doc.icon}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                          className={styles.itemIconStyle}
                        />
                      ) : (
                        <span aria-hidden="true" className={styles.itemFallbackIconStyle}>
                          {doc.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className={styles.itemBodyStyle}>
                        <span className={styles.itemHeaderStyle}>
                          <span className={styles.itemTitleStyle}>{doc.name}</span>
                          <span className={styles.itemBadgeStyle}>{doc.category}</span>
                        </span>
                        {summary && <span className={styles.itemSummaryStyle}>{summary}</span>}
                      </span>
                      <span
                        aria-hidden="true"
                        data-command-enter=""
                        className={styles.itemActionHintStyle}
                      >
                        ↵
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}

            {trimmed && entries.length > 0 && (
              <>
                <CommandSeparator />
                {hasLocalCatalog ? (
                  <CommandItem
                    value={FILTER_CATALOG_VALUE}
                    label={filterLabel}
                    className={styles.catalogActionStyle}
                    onSelect={() => {
                      window.dispatchEvent(
                        new CustomEvent(CATALOG_SEARCH_EVENT, { detail: { query: trimmed } }),
                      );
                      onClose();
                    }}
                  >
                    <span>{filterLabel}</span>
                    <span aria-hidden="true">→</span>
                  </CommandItem>
                ) : (
                  <CommandItem
                    value={FILTER_CATALOG_VALUE}
                    label={filterLabel}
                    className={styles.catalogActionStyle}
                    render={<a href={filterHref} />}
                    onSelect={() => {
                      onClose();
                    }}
                  >
                    <span>{filterLabel}</span>
                    <span aria-hidden="true">→</span>
                  </CommandItem>
                )}
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let isOpen = false;
let currentData: CommandSearchData | null = null;
let currentEngine: SearchEngine | null = null;
let lastTrigger: HTMLElement | null = null;

function renderCommandSearch() {
  if (!currentData || !currentEngine) return;
  if (!root) {
    host = document.createElement("div");
    host.dataset.commandSearchHost = "";
    document.body.append(host);
    root = createRoot(host);
  }
  root.render(
    <CommandSearchDialog
      open={isOpen}
      data={currentData}
      engine={currentEngine}
      finalFocus={() => lastTrigger}
      onClose={() => {
        isOpen = false;
        renderCommandSearch();
      }}
    />,
  );
}

function disposeHost() {
  root?.unmount();
  root = null;
  host?.remove();
  host = null;
  isOpen = false;
  currentData = null;
  currentEngine = null;
  lastTrigger = null;
}

export function openCommandSearch(
  trigger?: HTMLElement | null,
  options?: { documents?: readonly SearchDocument[] },
): boolean {
  const button = trigger ?? document.querySelector<HTMLElement>("[data-command-search]");
  if (!button) return false;
  const data = parseCommandSearchData(button.dataset.commandSearch);
  if (!data) return false;
  lastTrigger = button;
  currentData = data;
  currentEngine = getSearchEngine(options?.documents);
  isOpen = true;
  renderCommandSearch();
  return true;
}

export function toggleCommandSearch(
  trigger?: HTMLElement | null,
  options?: { documents?: readonly SearchDocument[] },
): boolean {
  if (isOpen) {
    isOpen = false;
    renderCommandSearch();
    return true;
  }
  return openCommandSearch(trigger, options);
}

export function enableCommandSearch(options?: {
  documents?: readonly SearchDocument[];
}): () => void {
  const trigger = document.querySelector<HTMLElement>("[data-command-search]");
  if (!trigger) return () => {};
  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    openCommandSearch(trigger, options);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      toggleCommandSearch(trigger, options);
    }
  };
  trigger.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);
  const dispose = () => {
    trigger.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKeyDown);
    disposeHost();
  };
  import.meta.hot?.accept(() => location.reload());
  import.meta.hot?.dispose(dispose);
  return dispose;
}

import.meta.hot?.dispose(disposeHost);
