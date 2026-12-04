// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { JSX } from "hono/jsx";

/**
 * Renders a `hono/jsx` element to a string of markup. Hono escapes text and
 * attribute values and quotes every attribute; raw markup reaches the output
 * only through `dangerouslySetInnerHTML`.
 * @remarks The element's own `toString` does the work and returns a promise
 *   only for an async component, so it is awaited either way.
 */
export async function renderFragment(element: JSX.Element): Promise<string> {
  return (await element).toString();
}

/** Renders an element as a whole document, with the HTML doctype first. */
export async function renderDocument(element: JSX.Element): Promise<string> {
  return `<!DOCTYPE html>${await renderFragment(element)}`;
}
