import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { css, cx } from "../../styled-system/css";
import { flex } from "../../styled-system/patterns";
import { button } from "../../styled-system/recipes";
import { catalogCategories, sortedDashboards } from "../catalog.ts";
import { ALL_CATEGORY, type CatalogControlsData } from "../catalog-controls.ts";
import { baseLocale, type Locale } from "../i18n.ts";
import { registryLink } from "../metrix.ts";
import * as m from "../paraglide/messages.js";
import type { Manifest } from "../registry.ts";
import { ActionLink } from "./action-link.tsx";
import { CatalogControls } from "./catalog-controls.tsx";
import { CopyButton } from "./copy-button.tsx";
import { DashboardCard } from "./dashboard.tsx";
import { previewLabelsAttribute } from "./dashboard-previews.tsx";
import { pageContainer, Site } from "./site.tsx";

function buildControlsData(manifest: Manifest, locale: Locale): CatalogControlsData {
  const total = manifest.registry.dashboards.length;
  const categories = catalogCategories(manifest.registry.dashboards);
  return {
    locale,
    countTemplates: {
      one: m.dashboard_count({ count: 1 }, { locale }).replace("1", "{count}"),
      other: m.dashboard_count({ count: 2 }, { locale }).replace("2", "{count}"),
    },
    categories: [
      {
        value: ALL_CATEGORY,
        label: m.category_all({}, { locale }),
        count: total,
      },
      ...categories.map(({ value, count }) => ({
        value,
        label: value,
        count,
      })),
    ],
    sorts: [
      { value: "relevance", label: m.sort_relevance({}, { locale }) },
      { value: "weighted", label: m.sort_weighted({}, { locale }) },
      { value: "stars-desc", label: m.sort_stars_desc({}, { locale }) },
      { value: "stars-asc", label: m.sort_stars_asc({}, { locale }) },
    ],
    labels: {
      category: m.category({}, { locale }),
      sort: m.sort_label({}, { locale }),
      search: m.search_label({}, { locale }),
      searchPlaceholder: m.search_placeholder({}, { locale }),
      searchClear: m.search_clear({}, { locale }),
      searchEmpty: m.search_empty({}, { locale }),
      searchReset: m.search_reset({}, { locale }),
    },
  };
}

export function Home({ manifest, locale = baseLocale }: { manifest: Manifest; locale?: Locale }) {
  const dashboards = sortedDashboards(manifest);
  const controlsData = buildControlsData(manifest, locale);
  return (
    <Site manifest={manifest} locale={locale}>
      <div className={pageContainer}>
        <section
          className={css({
            display: "grid",
            gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "minmax(0, 1.32fr) minmax(0, 1fr)" },
            alignItems: "center",
            gap: "10",
            py: { base: "6", md: "10" },
          })}
          aria-labelledby="intro"
        >
          <header className={css({ minWidth: "0" })}>
            <h1
              id="intro"
              className={css({
                textStyle: "display",
                color: "fg.headline",
                _cjk: { fontSize: "clamp(2rem, 4.25vw, 3.75rem)" },
                "&:lang(ja)": {
                  fontSize: { base: "clamp(2rem, 10vw, 3rem)", sm: "clamp(2rem, 3.6vw, 3rem)" },
                  maxWidth: { base: "9em", sm: "none" },
                  wordBreak: { base: "normal", sm: "auto-phrase" },
                  lineBreak: "strict",
                },
              })}
            >
              {m.hero_heading({}, { locale })}
            </h1>
            <p
              className={css({
                textStyle: "lead",
                mt: "4",
                maxWidth: "36rem",
                color: "fg.muted",
                "&:lang(zh)": { wordBreak: "keep-all" },
                "&:lang(ja)": { wordBreak: "auto-phrase" },
              })}
            >
              {m.hero_description({}, { locale })}
            </p>
            <div className={flex({ gap: "3", wrap: "wrap", mt: "5", align: "start" })}>
              <ActionLink
                className={cx(
                  button(),
                  css({
                    minHeight: "11",
                    width: { base: "full", sm: "auto" },
                    px: "5",
                    fontSize: "sm",
                    _before: {
                      content: '""',
                      width: "3",
                      height: "3",
                      backgroundImage:
                        "linear-gradient(currentColor 0 0), linear-gradient(currentColor 0 0)",
                      backgroundSize: "100% 2px, 2px 100%",
                      backgroundPosition: "center",
                      backgroundRepeat: "no-repeat",
                    },
                  }),
                )}
                href={registryLink(manifest.registryURL)}
              >
                {m.add_registry({}, { locale })}
              </ActionLink>
              <Field
                name="registry-url"
                className={css({ flex: "1 1 20rem", minWidth: "0", gap: "1.5" })}
              >
                <div className={flex({ align: "stretch", minWidth: "0" })}>
                  <Input
                    readOnly
                    value={manifest.registryURL}
                    spellCheck={false}
                    data-select-on-click=""
                    className={css({
                      flex: "1",
                      width: "full",
                      minWidth: "0",
                      minHeight: "11",
                      px: "3",
                      bg: "bg.subtle",
                      fontFamily: "mono",
                      fontSize: "xs",
                      borderColor: "border.control",
                      borderRightWidth: "0",
                      textOverflow: "ellipsis",
                    })}
                  />
                  <CopyButton
                    value={manifest.registryURL}
                    label={m.copy({}, { locale })}
                    copiedLabel={m.copied({}, { locale })}
                    ariaLabel={m.copy_registry_url({}, { locale })}
                  />
                </div>
                <FieldLabel
                  className={css({
                    fontSize: "xs",
                    fontWeight: "normal",
                    color: "fg.muted",
                    textWrap: "balance",
                  })}
                >
                  {m.registry_url_label({}, { locale })}
                </FieldLabel>
              </Field>
            </div>
          </header>
          <svg
            aria-hidden="true"
            viewBox="0 0 480 256"
            className={css({
              display: { base: "none", lg: "block" },
              width: "full",
              color: "fg",
              bg: "bg.muted",
              fill: "currentColor",
            })}
          >
            <rect width="256" height="256" className={css({ fill: "accent" })} />
            <circle cx="128" cy="128" r="108" />
            <path d="M128 0H256V128H128Z" className={css({ fill: "accent" })} />
            <circle cx="128" cy="128" r="54" className={css({ fill: "accent" })} />
            <path d="M140 8Q185 8 216 40Q248 71 248 116H140Z" className={css({ fill: "bg" })} />
            <path d="M276 128V96H296V128Z M308 128V70H328V128Z M340 128V82H360V128Z M372 128V50H392V128Z M404 128V60H424V128Z M436 128V22H456V128Z" />
            <rect x="256" y="128" width="224" height="128" />
            <path
              d="M256 218L272 218L314 176L348 210L406 152L448 194L488 154"
              fill="none"
              strokeWidth="8"
              className={css({ stroke: "bg" })}
            />
            <circle cx="406" cy="152" r="12" className={css({ fill: "accent" })} />
          </svg>
        </section>
        <section
          className={css({ layerStyle: "placard", pt: "5" })}
          aria-labelledby="dashboards"
          data-catalog-section=""
          data-preview-labels={previewLabelsAttribute(locale)}
        >
          <div
            className={css({
              display: "grid",
              alignItems: "center",
              gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "auto minmax(0, 1fr)" },
              columnGap: "6",
              rowGap: "4",
              mb: "5",
            })}
          >
            <header
              className={flex({ align: "baseline", wrap: "wrap", columnGap: "3", rowGap: "1" })}
            >
              <h2 id="dashboards" className={css({ textStyle: "heading" })}>
                {m.catalog_heading({}, { locale })}
              </h2>
              <small
                className={css({ fontSize: "sm", color: "fg.muted", whiteSpace: "nowrap" })}
                data-catalog-count=""
                aria-live="polite"
              >
                {m.dashboard_count({ count: dashboards.length }, { locale })}
              </small>
            </header>
            <div
              data-catalog-controls={JSON.stringify(controlsData)}
              className={css({ display: "contents" })}
            >
              <CatalogControls data={controlsData} />
            </div>
          </div>
          <div
            data-catalog-grid=""
            className={css({
              display: "grid",
              gridTemplateColumns: {
                base: "minmax(0, 1fr)",
                md: "repeat(2, minmax(0, 1fr))",
                lg: "repeat(3, minmax(0, 1fr))",
              },
              columnGap: "6",
              rowGap: "10",
            })}
          >
            {dashboards.map((dashboard, index) => (
              <DashboardCard
                key={dashboard.id}
                dashboard={dashboard}
                manifest={manifest}
                locale={locale}
                defaultOrder={index}
              />
            ))}
          </div>
        </section>
      </div>
    </Site>
  );
}
