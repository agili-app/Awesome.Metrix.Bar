import { css, cx } from "../../styled-system/css";
import { badge } from "../../styled-system/recipes";
import { dashboardIcon, dashboardPreviews } from "../catalog.ts";
import { dashboardPath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import type { PreviewLightboxLabels, PreviewSlide } from "../preview-lightbox.ts";
import type { Dashboard, Manifest } from "../registry.ts";

const galleryGrids = {
  1: css({ display: "grid", gap: "4", gridTemplateColumns: "minmax(0, 1fr)", maxW: "36rem" }),
  2: css({
    display: "grid",
    gap: "4",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
  }),
  3: css({
    display: "grid",
    gap: "4",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" },
  }),
  4: css({
    display: "grid",
    gap: "4",
    gridTemplateColumns: {
      base: "minmax(0, 1fr)",
      sm: "repeat(2, minmax(0, 1fr))",
      lg: "repeat(4, minmax(0, 1fr))",
    },
  }),
  many: css({
    display: "grid",
    gap: "4",
    gridTemplateColumns: {
      base: "minmax(0, 1fr)",
      sm: "repeat(2, minmax(0, 1fr))",
      md: "repeat(3, minmax(0, 1fr))",
    },
  }),
} as const;

const pictureContents = css({ display: "contents" });

const containImage = css({
  display: "block",
  maxW: "full",
  w: "auto",
  h: "auto",
  objectFit: "contain",
});

function PreviewPicture({
  slide,
  loading,
  className,
}: {
  slide: PreviewSlide;
  loading: "eager" | "lazy";
  className: string;
}) {
  const image = (
    <img
      src={slide.src}
      alt={slide.alt}
      width={slide.width}
      height={slide.height}
      loading={loading}
      decoding="async"
      className={className}
    />
  );
  if (!slide.dark) return image;
  return (
    <picture className={pictureContents}>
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

function previewSlides(dashboard: Dashboard, manifest: Manifest, locale: Locale): PreviewSlide[] {
  return dashboardPreviews(dashboard, manifest, locale).map((preview, index) => ({
    src: preview.path,
    width: preview.width,
    height: preview.height,
    alt: preview.alt ?? m.preview_alt({ name: dashboard.name, index: index + 1 }, { locale }),
    ...(preview.dark
      ? {
          dark: {
            src: preview.dark.path,
            width: preview.dark.width,
            height: preview.dark.height,
          },
        }
      : {}),
  }));
}

export function previewLabelsAttribute(locale: Locale): string {
  const labels: PreviewLightboxLabels = {
    close: m.preview_close({}, { locale }),
    previous: m.preview_previous({}, { locale }),
    next: m.preview_next({}, { locale }),
    openOriginal: m.preview_open_original({}, { locale }),
  };
  return JSON.stringify(labels);
}

const coverStyle = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  h: "clamp(15rem, 20vw, 18rem)",
  p: "4",
  bg: "bg.muted",
  overflow: "hidden",
});

export function DashboardPreviewCover({
  dashboard,
  manifest,
  locale,
}: {
  dashboard: Dashboard;
  manifest: Manifest;
  locale: Locale;
}) {
  const slides = previewSlides(dashboard, manifest, locale);
  const first = slides[0];
  if (!first) {
    const icon = dashboardIcon(dashboard.icon, manifest);
    return (
      <a
        href={dashboardPath(dashboard.id, locale)}
        data-prefetch
        aria-label={m.view_details({ name: dashboard.name }, { locale })}
        className={cx(coverStyle, css({ _hover: { bg: "bg.muted.hover" } }))}
      >
        {icon ? (
          <img
            className={css({
              width: "24",
              height: "24",
              objectFit: "contain",
              p: "3",
              bg: "white",
            })}
            src={icon}
            alt=""
            loading="lazy"
          />
        ) : (
          <span className={css({ textStyle: "display" })}>{dashboard.name.slice(0, 2)}</span>
        )}
      </a>
    );
  }
  return (
    <a
      href={first.src}
      target="_blank"
      rel="noopener noreferrer"
      data-preview-gallery={dashboard.name}
      data-previews={JSON.stringify(slides)}
      data-preview-trigger="0"
      aria-label={m.open_preview({ label: first.alt }, { locale })}
      className={cx(
        "dashboard-preview-cover",
        coverStyle,
        css({
          cursor: "zoom-in",
          transitionProperty: "background-color",
          transitionDuration: "fast",
          _hover: { bg: "bg.muted.hover" },
        }),
      )}
    >
      <PreviewPicture
        slide={first}
        loading="lazy"
        className={cx(containImage, css({ maxH: "full" }))}
      />
      {slides.length > 1 && (
        <span
          aria-hidden="true"
          className={cx(
            badge({ visual: "solid" }),
            css({ position: "absolute", right: "2", bottom: "2" }),
          )}
        >
          1 / {slides.length}
        </span>
      )}
    </a>
  );
}

export function DashboardPreviews({
  dashboard,
  manifest,
  locale,
}: {
  dashboard: Dashboard;
  manifest: Manifest;
  locale: Locale;
}) {
  const slides = previewSlides(dashboard, manifest, locale);
  if (!slides.length) return null;
  const gridClass =
    slides.length === 1
      ? galleryGrids[1]
      : slides.length === 2
        ? galleryGrids[2]
        : slides.length === 3
          ? galleryGrids[3]
          : slides.length === 4
            ? galleryGrids[4]
            : galleryGrids.many;
  return (
    <section
      className={cx("dashboard-previews", css({ gridColumn: { lg: "1 / -1" }, minWidth: "0" }))}
      aria-labelledby="previews"
      data-preview-gallery={dashboard.name}
      data-previews={JSON.stringify(slides)}
      data-preview-labels={previewLabelsAttribute(locale)}
    >
      <h2 id="previews" className={css({ textStyle: "heading", mb: "4" })}>
        {m.previews_heading({}, { locale })}
      </h2>
      <div className={gridClass}>
        {slides.map((slide, index) => (
          <figure key={slide.src} className={css({ m: "0", minWidth: "0" })}>
            <a
              href={slide.src}
              target="_blank"
              rel="noopener noreferrer"
              data-preview-trigger={index}
              aria-label={m.open_preview({ label: slide.alt }, { locale })}
              className={css({
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                h: "full",
                p: "3",
                bg: "bg.muted",
                cursor: "zoom-in",
                transitionProperty: "background-color",
                transitionDuration: "fast",
                _hover: { bg: "bg.muted.hover" },
              })}
            >
              <PreviewPicture
                slide={slide}
                loading={index === 0 ? "eager" : "lazy"}
                className={cx(containImage, css({ maxH: "26rem" }))}
              />
            </a>
          </figure>
        ))}
      </div>
    </section>
  );
}
