import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { css } from "../../styled-system/css";
import {
  stepPreviewIndex,
  type PreviewGalleryData,
  type PreviewSlide,
} from "../preview-lightbox.ts";
import * as styles from "./lightbox-styles.ts";
import { bindPreviewTriggers, readPreviewGallery } from "./preview-triggers.ts";

interface LightboxState {
  gallery: PreviewGalleryData;
  index: number;
}

function usePrefersDark(): boolean {
  const [dark, setDark] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    setDark(media.matches);
    const onChange = (event: MediaQueryListEvent) => setDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return dark;
}

function LightboxPicture({
  slide,
  alt,
  className,
}: {
  slide: PreviewSlide;
  alt: string;
  className: string;
}) {
  const image = (
    <img
      src={slide.src}
      alt={alt}
      width={slide.width}
      height={slide.height}
      className={className}
    />
  );
  if (!slide.dark) return image;
  return (
    <picture className={styles.pictureStyle}>
      <source
        media="(prefers-color-scheme: dark)"
        srcSet={slide.dark.src}
        width={slide.dark.width}
        height={slide.dark.height}
      />
      {image}
    </picture>
  );
}

function useLightboxEffects(
  open: boolean,
  state: LightboxState | null,
  prefersDark: boolean,
  onSelect: (nextIndex: number) => void,
) {
  const gallery = state?.gallery;
  const index = state?.index ?? 0;
  const count = gallery?.items.length ?? 0;

  useEffect(() => {
    if (!open || !gallery || gallery.items.length <= 1) return;
    // Preload sibling slides once per gallery open for instant stepping.
    for (const item of gallery.items) {
      const image = new Image();
      image.src = prefersDark && item.dark ? item.dark.src : item.src;
    }
  }, [open, gallery, prefersDark]);

  useEffect(() => {
    if (!open || !gallery || count <= 1) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onSelect(stepPreviewIndex(index, -1, count));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onSelect(stepPreviewIndex(index, 1, count));
      } else if (event.key === "Home") {
        event.preventDefault();
        onSelect(0);
      } else if (event.key === "End") {
        event.preventDefault();
        onSelect(count - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, gallery, index, count, onSelect]);
}

function PreviewLightbox({
  open,
  state,
  finalFocus,
  onSelect,
  onClose,
  onCloseComplete,
}: {
  open: boolean;
  state: LightboxState | null;
  finalFocus: () => HTMLElement | null;
  onSelect: (nextIndex: number) => void;
  onClose: () => void;
  onCloseComplete: () => void;
}) {
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const prefersDark = usePrefersDark();
  useLightboxEffects(open, state, prefersDark, onSelect);

  const count = state?.gallery.items.length ?? 0;
  const current = state?.gallery.items[state.index];
  const labels = state?.gallery.labels;
  const originalHref = current
    ? prefersDark && current.dark
      ? current.dark.src
      : current.src
    : "";

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!state || !start || count <= 1) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(touch.clientY - start.y)) {
      onSelect(stepPreviewIndex(state.index, dx < 0 ? 1 : -1, count));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) onCloseComplete();
      }}
    >
      <DialogBackdrop className={styles.backdropStyle} />
      <DialogContent
        className={styles.contentStyle}
        initialFocus="content"
        finalFocus={finalFocus}
        data-testid="preview-lightbox"
      >
        {state && current && labels && (
          <>
            <header className={styles.headerStyle}>
              <div className={styles.titleGroupStyle}>
                <DialogTitle className={styles.titleStyle}>{state.gallery.title}</DialogTitle>
                {count > 1 && (
                  <span className={styles.counterStyle}>
                    {state.index + 1} / {count}
                  </span>
                )}
              </div>
              <div className={styles.actionsStyle}>
                <a
                  href={originalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.actionButtonStyle}
                >
                  {labels.openOriginal}
                  <span aria-hidden="true" className={css({ ml: "1" })}>
                    ↗
                  </span>
                </a>
                <DialogClose className={styles.closeButtonStyle} aria-label={labels.close}>
                  <span aria-hidden="true">✕</span>
                </DialogClose>
              </div>
            </header>

            <div className={styles.stageStyle} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              {count > 1 && (
                <button
                  type="button"
                  className={styles.prevButtonStyle}
                  aria-label={labels.previous}
                  onClick={() => onSelect(stepPreviewIndex(state.index, -1, count))}
                >
                  <span aria-hidden="true">‹</span>
                </button>
              )}
              <LightboxPicture
                key={current.src}
                slide={current}
                alt={current.alt}
                className={styles.stageImageStyle}
              />
              {count > 1 && (
                <button
                  type="button"
                  className={styles.nextButtonStyle}
                  aria-label={labels.next}
                  onClick={() => onSelect(stepPreviewIndex(state.index, 1, count))}
                >
                  <span aria-hidden="true">›</span>
                </button>
              )}
            </div>

            <footer className={styles.footerStyle}>
              <DialogDescription className={styles.captionStyle}>{current.alt}</DialogDescription>
              {count > 1 && (
                <div className={styles.thumbsStyle}>
                  {state.gallery.items.map((item, itemIndex) => (
                    <button
                      key={item.src}
                      type="button"
                      className={styles.thumbButtonStyle}
                      aria-label={item.alt}
                      aria-current={itemIndex === state.index ? "true" : undefined}
                      onClick={() => onSelect(itemIndex)}
                    >
                      <LightboxPicture slide={item} alt="" className={styles.thumbImageStyle} />
                    </button>
                  ))}
                </div>
              )}
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let isOpen = false;
let currentState: LightboxState | null = null;
let lastTrigger: HTMLAnchorElement | null = null;

function renderLightbox() {
  if (!root) {
    host = document.createElement("div");
    host.dataset.previewLightboxHost = "";
    document.body.append(host);
    root = createRoot(host);
  }
  root.render(
    <PreviewLightbox
      open={isOpen}
      state={currentState}
      finalFocus={() => lastTrigger}
      onSelect={(nextIndex) => {
        if (!currentState) return;
        currentState = { ...currentState, index: nextIndex };
        renderLightbox();
      }}
      onClose={() => {
        isOpen = false;
        renderLightbox();
      }}
      onCloseComplete={() => {
        // Retain slide content until the exit transition finishes so the dialog does not collapse to a border line.
        if (!isOpen) {
          currentState = null;
          renderLightbox();
        }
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
  currentState = null;
  lastTrigger = null;
}

export function openPreviewTrigger(trigger: HTMLAnchorElement): boolean {
  const next = readPreviewGallery(trigger);
  if (!next) return false;
  lastTrigger = trigger;
  currentState = next;
  isOpen = true;
  renderLightbox();
  return true;
}

export function enablePreviewLightbox(): () => void {
  const unbind = bindPreviewTriggers(openPreviewTrigger);
  const dispose = () => {
    unbind();
    disposeHost();
  };
  import.meta.hot?.accept(() => location.reload());
  import.meta.hot?.dispose(dispose);
  return dispose;
}

import.meta.hot?.dispose(disposeHost);
