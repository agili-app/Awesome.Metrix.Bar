async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall back to execCommand when Clipboard API is blocked or unavailable.
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

export function enableCopyButtons(): () => void {
  const timers = new WeakMap<HTMLElement, number>();

  const setCopied = (button: HTMLElement, copied: boolean) => {
    const label = copied ? button.dataset.copiedLabel : button.dataset.copyLabel;
    const text = button.querySelector<HTMLElement>("[data-copy-text]");
    const copyIcon = button.querySelector<HTMLElement>('[data-copy-icon="copy"]');
    const copiedIcon = button.querySelector<HTMLElement>('[data-copy-icon="copied"]');
    if (copied) {
      button.dataset.copied = "";
    } else {
      delete button.dataset.copied;
    }
    if (text && label) text.textContent = label;
    if (copyIcon) copyIcon.hidden = copied;
    if (copiedIcon) copiedIcon.hidden = !copied;
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const input = target.closest<HTMLInputElement>("input[data-select-on-click]");
    if (input) {
      input.select();
      return;
    }

    const button = target.closest<HTMLElement>("[data-copy-value]");
    if (!button) return;
    const value = button.dataset.copyValue;
    if (!value) return;

    void copyText(value).then((ok) => {
      if (!ok) return;
      const previous = timers.get(button);
      if (previous !== undefined) window.clearTimeout(previous);
      setCopied(button, true);
      const timer = window.setTimeout(() => {
        setCopied(button, false);
        timers.delete(button);
      }, 2000);
      timers.set(button, timer);
    });
  };

  document.addEventListener("click", onClick);
  return () => {
    document.removeEventListener("click", onClick);
  };
}
