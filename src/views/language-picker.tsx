import { css } from "../../styled-system/css";
import { languageNames, locales, localePath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import { LanguageIcon } from "./icons.tsx";

export function LanguagePicker({ locale, path }: { locale: Locale; path: string }) {
  const label = `${m.language_picker({}, { locale })}: ${languageNames[locale]}`;
  return (
    <details className={css({ position: "relative" })}>
      <summary
        aria-label={label}
        title={label}
        className={css({
          cursor: "pointer",
          listStyle: "none",
          "&::-webkit-details-marker": { display: "none" },
        })}
      >
        <LanguageIcon />
      </summary>
      <ul
        aria-label={m.language_picker({}, { locale })}
        className={css({
          position: "absolute",
          right: "0",
          top: "calc(100% + 0.5rem)",
          zIndex: "20",
          width: "max-content",
          minWidth: "44",
          layerStyle: "card",
          boxShadow: "lg",
          p: "1.5",
          listStyle: "none",
          display: "grid",
          gap: "0.5",
        })}
      >
        {locales.map((language) => {
          const isCurrent = language === locale;
          return (
            <li key={language}>
              <a
                href={localePath(path, language)}
                data-prefetch={isCurrent ? undefined : ""}
                hrefLang={language}
                lang={language}
                aria-current={isCurrent ? "page" : undefined}
                className={css({
                  display: "block",
                  width: "full",
                  px: "3",
                  py: "1.5",
                  rounded: "sm",
                  color: "fg",
                  _hover: { bg: "bg.muted" },
                  _currentPage: { bg: "accent.wash", fontWeight: "semibold" },
                })}
              >
                {languageNames[language]}
              </a>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
