/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { visuallyHidden } from "../VisuallyHidden/VisuallyHidden.css";

/**
 * The page's two live regions, empty and hidden from sight: a polite `status`
 * and an assertive `alert`. A page script writes what it has to say into them
 * and finds them by their test ids (`app/copyCodeScript.ts`), so a page draws
 * one pair and no other part of the host makes a live region. The map
 * interface has its own pair; draw these only on a page that has no map.
 */
export function LiveRegions() {
  return (
    <>
      <div
        class={visuallyHidden}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="live-region-polite"
      />
      <div
        class={visuallyHidden}
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        data-testid="live-region-assertive"
      />
    </>
  );
}
