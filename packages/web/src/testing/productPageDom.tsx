/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach } from "vitest";
import { ProductPage } from "../product/ProductPage";
import type { ReleaseFacts } from "../product/releaseDate";

/*
 * Helper for the product page's tests: the page as the Worker writes it,
 * parsed into the test's document, where Testing Library's `screen` finds it.
 */

/** The release the tests name, as the changelog gives it. */
export const TEST_RELEASE: ReleaseFacts = {
  version: "0.1.0",
  date: "2026-11-21",
};

/** The page's markup, which hono writes as a string at once because no part of the page is async. */
export function productPageHtml(release: ReleaseFacts = TEST_RELEASE): string {
  const html = (<ProductPage release={release} />).toString();
  if (typeof html !== "string") {
    throw new Error("The product page rendered asynchronously.");
  }
  return html;
}

/** Draws the page into the document's body and returns the element that holds it. */
export function renderProductPage(release: ReleaseFacts = TEST_RELEASE): {
  readonly container: HTMLElement;
} {
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = productPageHtml(release);
  return { container };
}

afterEach(() => {
  document.body.replaceChildren();
});
