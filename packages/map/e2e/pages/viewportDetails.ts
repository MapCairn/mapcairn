// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Tags a test at a desktop-sized viewport. The phone project of the host's
 * `playwright.config.ts` leaves these out (`DESKTOP_VIEWPORT_TAG` in
 * `packages/web/e2e/support/states.ts`): a phone emulated at 1280 pixels
 * wide is not a device anyone has, and the desktop project covers the size.
 */
export function viewportDetails(viewport: { readonly width: number }): {
  readonly tag: string[];
} {
  return { tag: viewport.width >= 1280 ? ["@desktop-viewport"] : [] };
}
