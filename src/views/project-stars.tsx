import { css, cx } from "../../styled-system/css";
import type { Locale } from "../i18n.ts";
import * as m from "../paraglide/messages.js";

export function ProjectStars({
  repository,
  stars,
  locale,
}: {
  repository: string;
  stars: number | null;
  locale: Locale;
}) {
  const value = stars?.toLocaleString(locale) ?? "—";
  const label =
    stars === null
      ? m.stars_unavailable({ repository }, { locale })
      : m.stars_count({ repository, value, count: stars }, { locale });
  const width = 22 + value.length * 7;
  return (
    <a
      className={cx(
        "project-stars",
        css({
          display: "inline-flex",
          flexShrink: "0",
          minHeight: "6",
          color: "fg",
          _hover: { color: "accent" },
          "& path": { fill: "currentColor" },
          "& text": {
            fill: "currentColor",
            fontFamily: "mono",
            fontSize: "11px",
            fontWeight: "semibold",
          },
        }),
      )}
      href={`https://github.com/${repository}`}
      aria-label={label}
      title={label}
    >
      <svg
        width={width}
        height={24}
        viewBox={`0 0 ${width} 24`}
        aria-hidden="true"
        focusable="false"
      >
        <path d="m10 4 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7Z" />
        <text x={width} y={16} textAnchor="end">
          {value}
        </text>
      </svg>
    </a>
  );
}
