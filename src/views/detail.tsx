import { css, cx } from "../../styled-system/css";
import { grid } from "../../styled-system/patterns";
import { button, textLink } from "../../styled-system/recipes";
import { dashboardDescription, dashboardLinks, dashboardSummary } from "../catalog.ts";
import { baseLocale, dashboardPath, localePath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import type { Dashboard, Manifest } from "../registry.ts";
import { ActionLink } from "./action-link.tsx";
import { CopyButton } from "./copy-button.tsx";
import { DashboardIcon } from "./dashboard-icon.tsx";
import { DashboardInfo } from "./dashboard-info.tsx";
import { DashboardPreviews } from "./dashboard-previews.tsx";
import { ExternalArrow } from "./icons.tsx";
import { pageContainer, Site } from "./site.tsx";

const sectionDividerStyle = css({
  borderTopWidth: "thin",
  borderColor: "border",
  pt: "6",
});

const overviewListStyle = css({
  display: "grid",
  gap: "2",
  mt: "4",
  pl: "5",
  listStyleType: "disc",
  color: "fg.muted",
});

const requirementsStyle = css({
  mt: "4",
  fontSize: "sm",
  color: "fg.muted",
});

const requirementsLabelStyle = css({
  textStyle: "eyebrow",
  color: "fg.subtle",
  mr: "2",
});

const verifyDetailsStyle = css({
  "& summary": { cursor: "pointer", fontWeight: "semibold", minHeight: "8" },
});

const verifyDetailsDividerStyle = css({
  borderTopWidth: "thin",
  borderColor: "border",
  pt: "5",
});

export function DashboardDetail({
  dashboard,
  manifest,
  locale = baseLocale,
}: {
  dashboard: Dashboard;
  manifest: Manifest;
  locale?: Locale;
}) {
  const links = dashboardLinks(dashboard, manifest);
  const repository = manifest.dashboardRepositories[dashboard.id];
  const description = dashboardDescription(dashboard, manifest, locale);
  const summary = dashboardSummary(dashboard, manifest, locale);
  return (
    <Site manifest={manifest} locale={locale} path={dashboardPath(dashboard.id)}>
      <div className={pageContainer}>
        <nav
          className={css({
            py: { base: "5", md: "8" },
            color: "fg.muted",
            fontSize: "sm",
          })}
          aria-label={m.breadcrumb({}, { locale })}
        >
          <ol
            className={css({
              display: "flex",
              gap: "2",
              listStyle: "none",
              "& li:first-child": { flexShrink: "0" },
              "& li + li": { display: "flex", minWidth: "0" },
              "& li + li::before": { content: '"/"', mr: "2", color: "fg.subtle" },
            })}
          >
            <li>
              <a
                className={textLink({ tone: "muted" })}
                href={localePath("/", locale)}
                data-prefetch
              >
                {m.dashboards({}, { locale })}
              </a>
            </li>
            <li aria-current="page">{dashboard.name}</li>
          </ol>
        </nav>
        <div
          className={css({
            display: "grid",
            gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "minmax(0, 1.75fr) minmax(0, 1fr)" },
            gap: { base: "8", lg: "12" },
            alignItems: "start",
          })}
        >
          <header
            className={css({
              display: "flex",
              alignItems: "start",
              gap: "4",
              flexDirection: { base: "column", md: "row" },
              minWidth: "0",
            })}
          >
            <DashboardIcon dashboard={dashboard} manifest={manifest} loading="eager" />
            <div className={grid({ gap: "4", minWidth: "0" })}>
              {dashboard.category && (
                <p className={css({ textStyle: "eyebrow", color: "accent" })}>
                  {dashboard.category}
                </p>
              )}
              <h1 className={css({ textStyle: "display", color: "fg.headline" })}>
                {dashboard.name}
              </h1>
              <p className={css({ textStyle: "lead", color: "fg.muted", whiteSpace: "pre-line" })}>
                {summary ?? m.fallback_description({}, { locale })}
              </p>
              {links.repository && repository && (
                <a
                  className={cx(textLink(), css({ justifySelf: "start", fontSize: "sm" }))}
                  href={links.repository}
                  aria-label={m.view_repository({ repository }, { locale })}
                >
                  {m.github_project({}, { locale })} <ExternalArrow />
                </a>
              )}
            </div>
          </header>
          <article
            className={css({
              layerStyle: "placard",
              pt: "4",
              minWidth: "0",
              display: "grid",
              gap: "4",
            })}
            aria-labelledby="install"
          >
            <h2 id="install" className={css({ textStyle: "heading" })}>
              {m.install_heading({}, { locale })}
            </h2>
            <ActionLink className={button()} href={links.install}>
              {m.install_in_app({}, { locale })}
            </ActionLink>
            <ActionLink className={button({ visual: "secondary" })} href={links.download} download>
              {m.download_bar({}, { locale })}
            </ActionLink>
            <a
              className={cx(
                textLink({ tone: "muted" }),
                css({ justifySelf: "center", fontSize: "sm" }),
              )}
              href={
                locale.startsWith("zh-")
                  ? "https://metrix.bar/zh/download"
                  : "https://metrix.bar/download"
              }
            >
              {m.download_app({}, { locale })} <ExternalArrow />
            </a>
          </article>
          <DashboardPreviews dashboard={dashboard} manifest={manifest} locale={locale} />
          <div
            className={css({
              display: "grid",
              gap: "10",
              minWidth: "0",
              "& h2": { textStyle: "heading", mb: "4" },
              "& p": { color: "fg.muted" },
            })}
          >
            {description && (
              <section aria-labelledby="overview">
                <h2 id="overview">{m.overview_heading({}, { locale })}</h2>
                <p>{description.overview}</p>
                <ul className={overviewListStyle}>
                  {description.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <p className={requirementsStyle}>
                  <span className={requirementsLabelStyle}>
                    {m.requirements_label({}, { locale })}
                  </span>
                  {description.requirements}
                </p>
              </section>
            )}
            {dashboard.docs && (
              <section
                aria-labelledby="setup"
                className={description ? sectionDividerStyle : undefined}
              >
                <h2 id="setup">{m.setup_heading({}, { locale })}</h2>
                <p className={css({ whiteSpace: "pre-wrap" })}>{dashboard.docs}</p>
              </section>
            )}
            <details
              className={cx(
                verifyDetailsStyle,
                (description || dashboard.docs) && verifyDetailsDividerStyle,
              )}
            >
              <summary>{m.verify_download({}, { locale })}</summary>
              <div
                className={css({
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "stretch",
                  gap: "2",
                  mt: "3",
                })}
              >
                <code
                  className={css({
                    flex: "1 1 16rem",
                    display: "flex",
                    alignItems: "center",
                    p: "3.5",
                    bg: "bg.subtle",
                    rounded: "control",
                    borderWidth: "thin",
                    borderColor: "border",
                    fontFamily: "mono",
                    fontSize: "xs",
                    overflowWrap: "anywhere",
                  })}
                >
                  {dashboard.sha256}
                </code>
                <CopyButton
                  value={dashboard.sha256}
                  label={m.copy({}, { locale })}
                  copiedLabel={m.copied({}, { locale })}
                  ariaLabel={m.copy_sha256({}, { locale })}
                />
              </div>
            </details>
          </div>
          <DashboardInfo
            updatedAt={manifest.dashboardUpdatedAt[dashboard.id]!}
            dashboard={dashboard}
            homepage={links.homepage}
            locale={locale}
          />
        </div>
        <p className={css({ mt: "12", fontSize: "sm" })}>
          <a className={textLink()} href={`${localePath("/", locale)}#dashboards`} data-prefetch>
            ← {m.browse_all({}, { locale })}
          </a>
        </p>
      </div>
    </Site>
  );
}
