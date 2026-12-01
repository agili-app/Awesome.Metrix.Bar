import { css, cx } from "../../styled-system/css";
import { grid } from "../../styled-system/patterns";
import { button, textLink } from "../../styled-system/recipes";
import { dashboardLinks } from "../catalog.ts";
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
  return (
    <Site manifest={manifest} locale={locale} path={dashboardPath(dashboard.id)}>
      <div className={pageContainer}>
        <nav
          className={css({
            py: "4",
            mb: { base: "5", md: "8" },
            color: "fg.muted",
            fontSize: "sm",
          })}
          aria-label={m.breadcrumb({}, { locale })}
        >
          <ol
            className={css({
              display: "flex",
              flexWrap: "wrap",
              gap: "3",
              listStyle: "none",
              "& li + li::before": { content: '"/"', mr: "3", color: "fg.subtle" },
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
            gap: { base: "8", lg: "10" },
            alignItems: "start",
          })}
        >
          <header
            className={css({
              display: "flex",
              alignItems: "start",
              gap: "4",
              py: "2",
              minWidth: "0",
            })}
          >
            <DashboardIcon dashboard={dashboard} manifest={manifest} loading="eager" />
            <div className={grid({ gap: "4", minWidth: "0" })}>
              {dashboard.category && (
                <p className={css({ textStyle: "eyebrow", color: "fg.muted" })}>
                  {dashboard.category}
                </p>
              )}
              <h1 className={css({ textStyle: "display", color: "fg.headline" })}>
                {dashboard.name}
              </h1>
              <p className={css({ textStyle: "lead", color: "fg.muted", whiteSpace: "pre-line" })}>
                {dashboard.description ?? m.fallback_description({}, { locale })}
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
            className={css({ layerStyle: "offShadow", p: "6", display: "grid", gap: "4" })}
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
            {dashboard.docs && (
              <section aria-labelledby="setup">
                <h2 id="setup">{m.setup_heading({}, { locale })}</h2>
                <p className={css({ whiteSpace: "pre-wrap" })}>{dashboard.docs}</p>
              </section>
            )}
            <details
              className={cx(verifyDetailsStyle, dashboard.docs && verifyDetailsDividerStyle)}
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
                    rounded: "md",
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
          <DashboardInfo dashboard={dashboard} homepage={links.homepage} locale={locale} />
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
