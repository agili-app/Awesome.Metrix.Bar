import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { css } from "../../styled-system/css";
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

const triggerStyle = css({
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

const contentStyle = css({
  minWidth: "44",
  layerStyle: "card",
  boxShadow: "lg",
  p: "1.5",
  display: "grid",
  gap: "0.5",
  transformOrigin: "var(--transform-origin)",
  transitionProperty: "opacity, transform",
  transitionDuration: "fast",
  "&[data-starting-style], &[data-ending-style]": {
    opacity: "0",
    transform: "scale(0.96)",
  },
});

const itemStyle = css({
  display: "flex",
  alignItems: "center",
  width: "full",
  px: "3",
  py: "1.5",
  rounded: "control",
  color: "fg",
  fontSize: "sm",
  fontWeight: "medium",
  textDecoration: "none",
  _currentPage: { bg: "accent.wash", fontWeight: "semibold" },
  "&[data-highlighted]": { bg: "accent.subtle" },
});

export function LanguagePickerMenu({
  data,
  onOpenChange,
}: {
  data: LanguagePickerData;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger aria-label={data.label} title={data.label} className={triggerStyle}>
        <LanguageIcon />
      </MenuTrigger>
      <MenuContent
        keepMounted
        side="bottom"
        align="end"
        sideOffset={8}
        aria-label={data.menuLabel}
        className={contentStyle}
      >
        {data.items.map((item) => (
          <MenuItem
            key={item.locale}
            value={item.locale}
            className={itemStyle}
            render={
              <a
                href={item.href}
                data-prefetch={item.current ? undefined : ""}
                hrefLang={item.locale}
                lang={item.locale}
                aria-current={item.current ? "page" : undefined}
              />
            }
          >
            {item.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
