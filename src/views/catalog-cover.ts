import { createElement } from "react";

interface CatalogCoverProps {
  className?: string;
  ink: string;
  accent: string;
  background: string;
  paper: string;
}

// The Node OG renderer imports this component directly without a JSX transform.
export function CatalogCover({ className, ink, accent, background, paper }: CatalogCoverProps) {
  return createElement(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      "aria-hidden": true,
      viewBox: "0 0 480 256",
      className,
      fill: ink,
    },
    createElement("rect", { width: 480, height: 256, fill: paper }),
    createElement("rect", { width: 256, height: 256, fill: accent }),
    createElement("circle", { cx: 128, cy: 128, r: 108 }),
    createElement("path", { d: "M128 0H256V128H128Z", fill: accent }),
    createElement("circle", { cx: 128, cy: 128, r: 54, fill: accent }),
    createElement("path", { d: "M140 8Q185 8 216 40Q248 71 248 116H140Z", fill: background }),
    createElement("path", {
      d: "M276 128V96H296V128Z M308 128V70H328V128Z M340 128V82H360V128Z M372 128V50H392V128Z M404 128V60H424V128Z M436 128V22H456V128Z",
    }),
    createElement("rect", { x: 256, y: 128, width: 224, height: 128 }),
    createElement("path", {
      d: "M256 218L272 218L314 176L348 210L406 152L448 194L488 154",
      fill: "none",
      strokeWidth: 8,
      stroke: background,
    }),
    createElement("circle", { cx: 406, cy: 152, r: 12, fill: accent }),
  );
}
