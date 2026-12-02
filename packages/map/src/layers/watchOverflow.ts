// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Says whether an element's content is taller than the element, so it scrolls,
 * now and again whenever the element or one of its children changes size: the
 * content grows without the element growing when something else caps its
 * height. Where there is no `ResizeObserver` it says the content fits, once.
 *
 * @param element The scrolling element, which must be on the page.
 * @param report Called with the answer, at once and after each change.
 * @returns A function that stops watching.
 */
export function watchOverflow(
  element: HTMLElement,
  report: (scrolls: boolean) => void,
): () => void {
  if (typeof ResizeObserver === "undefined") {
    report(false);
    return () => {};
  }
  const check = () => report(element.scrollHeight > element.clientHeight);
  check();
  const observer = new ResizeObserver(check);
  observer.observe(element);
  for (const child of element.children) {
    observer.observe(child);
  }
  return () => observer.disconnect();
}
