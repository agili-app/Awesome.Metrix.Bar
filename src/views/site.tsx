import type { ReactNode } from "react";
import { css, cx } from "../../styled-system/css";
import { container, flex } from "../../styled-system/patterns";
import { textLink } from "../../styled-system/recipes";
import type { CommandSearchData } from "../command-search.ts";
import { localePath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import { INDEX_PATH, RSS_PATH, type Manifest } from "../registry.ts";
import { CommandSearchTrigger } from "./command-search-trigger.tsx";
import { DiscordIcon, ExternalArrow, GitHubIcon, TelegramIcon } from "./icons.tsx";
import { LanguagePicker } from "./language-picker.tsx";
import "./site.css";

export const pageContainer = container({
  width: "full",
  maxWidth: "1320px",
  px: { base: "5", md: "8" },
});

export function Site({
  manifest,
  locale,
  path = "/",
  children,
}: {
  manifest: Manifest;
  locale: Locale;
  path?: string;
  children: ReactNode;
}) {
  const homePath = localePath("/", locale);
  const githubLabel = m.site_github_label({}, { locale });
  const discordLabel = m.site_discord_label({}, { locale });
  const telegramLabel = m.site_telegram_label({}, { locale });
  const searchData: CommandSearchData = {
    locale,
    homeHref: homePath,
    dashboardHrefPrefix: localePath("/dashboards/", locale),
    labels: {
      trigger: m.search_label({}, { locale }),
      title: m.search_dialog_title({}, { locale }),
      placeholder: m.search_placeholder({}, { locale }),
      empty: m.search_empty({}, { locale }),
      dashboards: m.dashboards({}, { locale }),
      clear: m.search_clear({}, { locale }),
      close: m.search_close({}, { locale }),
      filterCatalogTemplate: m.search_filter_catalog({ query: "{query}" }, { locale }),
    },
  };
  return (
    <>
      <a
        className={css({
          position: "absolute",
          top: "4",
          left: "4",
          zIndex: "10",
          px: "4",
          py: "2",
          bg: "accent",
          color: "fg.onAccent",
          fontWeight: "semibold",
          borderWidth: "thick",
          borderColor: "border.ink",
          rounded: "control",
          transform: "translateY(-200%)",
          _focus: { transform: "translateY(0)" },
        })}
        href="#main"
      >
        {m.skip_content({}, { locale })}
      </a>
      <header className={css({ borderBottomWidth: "thin", borderColor: "border.ink" })}>
        <nav
          className={cx(
            pageContainer,
            flex({ align: "center", justify: "space-between", gap: "2", wrap: "wrap" }),
            css({ position: "relative", py: { base: "3", md: "4" } }),
          )}
          aria-label={m.main_navigation({}, { locale })}
        >
          <a
            className={css({
              display: "inline-flex",
              alignItems: "center",
              gap: "2.5",
              fontWeight: "extrabold",
              fontSize: { base: "lg", md: "xl" },
              letterSpacing: "-0.045em",
            })}
            href={homePath}
            data-prefetch
          >
            <span
              aria-hidden="true"
              className={css({
                width: "5",
                height: "5",
                bg: "accent",
                flexShrink: "0",
              })}
            />
            {manifest.registry.name}
          </a>
          <ul
            className={css({
              display: "flex",
              flexWrap: "wrap",
              width: { base: "full", sm: "auto" },
              alignItems: "center",
              gap: { base: "2.5", lg: "5" },
              listStyle: "none",
              fontSize: { base: "xs", sm: "sm" },
              fontWeight: "medium",
              "& > li > a": {
                display: "inline-flex",
                alignItems: "center",
                gap: "1",
                minHeight: "8",
                whiteSpace: "nowrap",
                color: "fg",
                transitionProperty: "color",
                transitionDuration: "fast",
                _hover: { color: "accent" },
              },
            })}
          >
            <li>
              <a href={`${homePath}#dashboards`} data-prefetch>
                {m.dashboards({}, { locale })}
              </a>
            </li>
            <li>
              <a href="https://metrix.bar/">
                Metrix.Bar <ExternalArrow />
              </a>
            </li>
            <li
              className={css({
                position: { base: "absolute", sm: "static" },
                top: "3",
                right: "14",
              })}
            >
              <CommandSearchTrigger data={searchData} />
            </li>
            <li className={css({ ml: { base: "auto", sm: "0" } })}>
              <a
                href="https://github.com/agili-app/Awesome.Metrix.Bar"
                aria-label={githubLabel}
                title={githubLabel}
              >
                <GitHubIcon />
              </a>
            </li>
            <li>
              <a
                href="https://agili.app/discord/metrix-bar"
                aria-label={discordLabel}
                title={discordLabel}
              >
                <DiscordIcon />
              </a>
            </li>
            <li>
              <a href="https://agili.app/telegram" aria-label={telegramLabel} title={telegramLabel}>
                <TelegramIcon />
              </a>
            </li>
            <li
              className={css({
                position: { base: "absolute", sm: "static" },
                top: "3",
                right: "5",
              })}
            >
              <LanguagePicker locale={locale} path={path} />
            </li>
          </ul>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer
        className={cx(
          pageContainer,
          css({
            mt: "20",
            py: "8",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "3",
            color: "fg.muted",
            fontSize: "sm",
            borderTopWidth: "thin",
            borderColor: "border",
          }),
        )}
      >
        <p>{m.footer_description({}, { locale })}</p>
        <p className={flex({ wrap: "wrap", columnGap: "4", rowGap: "1" })}>
          <a className={textLink({ tone: "muted" })} href={INDEX_PATH}>
            {m.registry_json({}, { locale })}
          </a>
          <a className={textLink({ tone: "muted" })} href={RSS_PATH}>
            {m.rss_feed({}, { locale })}
          </a>
          <a className={textLink({ tone: "muted" })} href="https://metrix.bar/docs/registries.md">
            {m.registry_guide({}, { locale })}
          </a>
        </p>
      </footer>
    </>
  );
}
