// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";

/**
 * The key combination that moves focus to the next (or, with `backward`, the
 * previous) focusable element, buttons included.
 *
 * WebKit on macOS leaves buttons and links out of the plain Tab order unless
 * the user turns on "Press Tab to highlight each item"; Option+Tab reaches
 * them. WebKit on Linux and every other engine follow plain Tab.
 */
export function tabKey(browserName: string, backward = false): string {
  const tab = backward ? "Shift+Tab" : "Tab";
  if (browserName === "webkit" && process.platform === "darwin") {
    return `Alt+${tab}`;
  }
  return tab;
}

/**
 * `tabKey` for the browser that runs `page`, for a helper that is given a page
 * and not the `browserName` fixture.
 */
export function pageTabKey(page: Page, backward = false): string {
  const browserName = page.context().browser()?.browserType().name() ?? "";
  return tabKey(browserName, backward);
}
