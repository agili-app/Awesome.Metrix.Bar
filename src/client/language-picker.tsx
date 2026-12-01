import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { LanguagePickerMenu, type LanguagePickerData } from "../views/language-picker-menu.tsx";

function parseLanguagePickerData(raw: string | undefined): LanguagePickerData | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as LanguagePickerData).label !== "string" ||
      typeof (parsed as LanguagePickerData).menuLabel !== "string" ||
      !Array.isArray((parsed as LanguagePickerData).items)
    ) {
      return undefined;
    }
    return parsed as LanguagePickerData;
  } catch {
    return undefined;
  }
}

export function enableLanguagePicker(
  onMenuToggle?: (container: HTMLElement, open: boolean) => void,
): () => void {
  const container = document.querySelector<HTMLElement>("[data-language-picker]");
  if (!container) return () => {};
  const data = parseLanguagePickerData(container.dataset.languagePicker);
  if (!data) return () => {};

  let root: Root | null = createRoot(container);
  flushSync(() => {
    root?.render(
      <LanguagePickerMenu
        data={data}
        onOpenChange={(open) => {
          onMenuToggle?.(container, open);
        }}
      />,
    );
  });

  const dispose = () => {
    root?.unmount();
    root = null;
  };
  import.meta.hot?.accept(() => location.reload());
  import.meta.hot?.dispose(dispose);
  return dispose;
}
