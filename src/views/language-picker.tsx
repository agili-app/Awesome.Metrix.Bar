import { css } from "../../styled-system/css";
import { languageNames, locales, localePath, type Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";
import { LanguageIcon } from "./icons.tsx";

export interface LanguagePickerItem {
  locale: string;
  label: string;
  href: string;
  current?: boolean;
}

export interface LanguagePickerData {
  label: string;
  menuLabel: string;
  items: LanguagePickerItem[];
}

export const languageTriggerStyle = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "8",
  minWidth: "8",
  px: "1",
  py: "0",
  borderWidth: "0",
  rounded: "control",
  bg: "transparent",
  color: "fg.muted",
  cursor: "pointer",
  transitionProperty: "color",
  transitionDuration: "fast",
  _hover: { color: "fg", bg: "transparent" },
  "&[data-open]": { color: "fg" },
});

export function LanguagePicker({ locale, path }: { locale: Locale; path: string }) {
  const menuLabel = m.language_picker({}, { locale });
  const data: LanguagePickerData = {
    label: `${menuLabel}: ${languageNames[locale]}`,
    menuLabel,
    items: locales.map((language) => ({
      locale: language,
      label: languageNames[language],
      href: localePath(path, language),
      ...(language === locale ? { current: true } : {}),
    })),
  };

  return (
    <span data-language-picker={JSON.stringify(data)} className={css({ display: "inline-flex" })}>
      <button
        type="button"
        data-slot="menu-trigger"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-label={data.label}
        title={data.label}
        className={languageTriggerStyle}
      >
        <LanguageIcon />
      </button>
      <ul aria-label={data.menuLabel} hidden>
        {data.items.map((item) => (
          <li key={item.locale}>
            <a
              href={item.href}
              data-prefetch={item.current ? undefined : ""}
              hrefLang={item.locale}
              lang={item.locale}
              aria-current={item.current ? "page" : undefined}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </span>
  );
}
