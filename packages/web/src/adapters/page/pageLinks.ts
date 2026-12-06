// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Leaves this page for `href`, in this tab, as following a link does. This
 * adapter is where the browser's location may be reached.
 */
export function goToPage(href: string): void {
  window.location.assign(href);
}

/**
 * Opens `href` in a new tab, with no way back to this page (`noopener`) and no
 * referrer (`noreferrer`), as a link with `target="_blank"` and those
 * attributes does.
 */
export function openPageInNewTab(href: string): void {
  window.open(href, "_blank", "noopener,noreferrer");
}
