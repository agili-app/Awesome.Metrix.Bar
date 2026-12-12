import { css, cx } from "../../styled-system/css";
import { button, card, textLink } from "../../styled-system/recipes";
import { dashboardLinks, dashboardSummary } from "../catalog.ts";
import { normalizeCategory } from "../catalog-controls.ts";
import { dashboardPath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import type { Dashboard, Manifest } from "../registry.ts";
import { ActionLink } from "./action-link.tsx";
import { Author } from "./author.tsx";
import { DashboardIcon } from "./dashboard-icon.tsx";
import { DashboardPreviewCover } from "./dashboard-previews.tsx";
import { ExternalArrow } from "./icons.tsx";
import { ProjectStars } from "./project-stars.tsx";

export function DashboardCard({
  dashboard,
  manifest,
  locale,
  defaultOrder,
}: {
  dashboard: Dashboard;
  manifest: Manifest;
  locale: Locale;
  defaultOrder?: number;
}) {
  const repository = manifest.dashboardRepositories[dashboard.id];
  const stars = repository ? (manifest.projectStars[repository] ?? null) : null;
  const links = dashboardLinks(dashboard, manifest);
  const detailHref = dashboardPath(dashboard.id, locale);
  const classes = card();
  return (
    <article
      className={cx("dashboard-card", classes.root)}
      data-dashboard-id={dashboard.id}
      data-category={normalizeCategory(dashboard.category)}
      data-stars={stars === null ? "" : String(stars)}
      data-default-order={defaultOrder}
    >
      <DashboardPreviewCover dashboard={dashboard} manifest={manifest} locale={locale} />
      <div className={classes.header}>
        {!!manifest.dashboardPreviews[dashboard.id]?.length && (
          <DashboardIcon dashboard={dashboard} manifest={manifest} />
        )}
        <div className={css({ flex: "1", minWidth: "0" })}>
          <div
            className={css({
              display: "flex",
              alignItems: "start",
              justifyContent: "space-between",
              gap: "1",
            })}
          >
            <h3 className={classes.title}>
              <a href={detailHref} data-prefetch>
                {dashboard.name}
              </a>
            </h3>
            {repository && <ProjectStars repository={repository} stars={stars} locale={locale} />}
          </div>
          <p className={classes.meta}>
            {dashboard.author && <Author name={dashboard.author} />}
            <span>v{dashboard.version}</span>
            {dashboard.category && <span>{dashboard.category}</span>}
          </p>
        </div>
      </div>
      <p className={classes.body}>
        {dashboardSummary(dashboard, manifest, locale) ?? m.fallback_description({}, { locale })}
      </p>
      <footer className={classes.footer}>
        <a
          className={textLink()}
          href={detailHref}
          data-prefetch
          aria-label={m.view_details({ name: dashboard.name }, { locale })}
        >
          {m.details({}, { locale })} <span aria-hidden="true">→</span>
        </a>
        {repository && (
          <a
            className={textLink({ tone: "muted" })}
            href={links.repository}
            aria-label={m.view_repository({ repository }, { locale })}
          >
            GitHub <ExternalArrow />
          </a>
        )}
        <ActionLink
          className={cx(button({ visual: "outline", size: "sm" }), css({ ml: "auto" }))}
          href={links.install}
          aria-label={m.install_named({ name: dashboard.name }, { locale })}
        >
          {m.install({}, { locale })}
        </ActionLink>
      </footer>
    </article>
  );
}
