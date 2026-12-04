// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { applyPageLanguage } from "./pageLanguage";
import { RELOAD_ATTRIBUTE } from "./pageMarkup";

/** What {@link startHostPage} reads and does, so a test can supply each. */
export interface HostPageDependencies {
  readonly document: Document;
  /** Starts reporting uncaught errors, and returns a function that stops it. */
  readonly installErrorReporting: () => () => void;
  /** The language this device wants, one the host offers. */
  readonly resolveLanguage: () => string;
  /** Reloads the page. */
  readonly reload: () => void;
}

/**
 * Whether a click was on a reload button, or inside one. One listener on the
 * document serves every such button, including one the language swap has just
 * brought into the page.
 */
function isReloadClick(event: Event): boolean {
  return (
    event.target instanceof Element &&
    event.target.closest(`[${RELOAD_ATTRIBUTE}]`) !== null
  );
}

/**
 * What every page of the reference host that follows the visitor's language
 * runs in the browser, in plain TypeScript: start reporting client errors,
 * show the page in the language this device wants (`lang`, `dir`, the content
 * and the tab title) and make a reload button reload.
 *
 * @remarks Reporting starts first, so a fault in the rest is reported. A page
 *   that needs more loads its own entry beside this.
 */
export function startHostPage(deps: HostPageDependencies): void {
  deps.installErrorReporting();
  applyPageLanguage(deps.document, deps.resolveLanguage());
  deps.document.addEventListener("click", (event) => {
    if (isReloadClick(event)) {
      deps.reload();
    }
  });
}
