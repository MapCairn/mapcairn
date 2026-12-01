// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** Calls `notify` whenever what the node holds changes, and returns the function that stops. */
export function watchContent(
  node: HTMLElement,
  notify: () => void,
): () => void {
  const observer = new MutationObserver(notify);
  observer.observe(node, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  return () => observer.disconnect();
}

/**
 * Whether the node holds something to see: an element, or text that is not
 * only white space. A comment or an empty text node shows nothing. A row with
 * nothing in it would still take its padding, so the sheet draws one only
 * while this holds.
 */
export function hasVisibleContent(node: HTMLElement): boolean {
  return [...node.childNodes].some(
    (child) =>
      child.nodeType === Node.ELEMENT_NODE ||
      (child.nodeType === Node.TEXT_NODE && child.textContent?.trim() !== ""),
  );
}
