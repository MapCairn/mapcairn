// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Whether focus arrived from the keyboard. Where `:focus-visible` is not
 * supported, focus is treated as keyboard focus, so the bar stays shown.
 */
function isKeyboardFocus(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * Watches whether keyboard focus is inside the map host. The host is
 * focusable, so a click or tap on the map focuses it too; that pointer focus
 * does not count, and a pointer press on the map ends keyboard focus. Focus
 * moving between elements inside the host does not count as leaving it.
 *
 * @param report Called with what is true after each change that may matter.
 * @returns How to stop watching.
 */
export function watchKeyboardFocus(
  host: HTMLElement,
  report: (keyboardFocus: boolean) => void,
): () => void {
  const onFocusIn = (event: FocusEvent) => {
    report(isKeyboardFocus(event.target));
  };
  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node && host.contains(next))) {
      report(false);
    }
  };
  const onPointerDown = () => {
    report(false);
  };
  host.addEventListener("focusin", onFocusIn);
  host.addEventListener("focusout", onFocusOut);
  host.addEventListener("pointerdown", onPointerDown);
  return () => {
    host.removeEventListener("focusin", onFocusIn);
    host.removeEventListener("focusout", onFocusOut);
    host.removeEventListener("pointerdown", onPointerDown);
  };
}
