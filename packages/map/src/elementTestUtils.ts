// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalog,
  EN_US_CATALOG,
  type MessageCatalog,
} from "@mapcairn/core";
import type { LitElement } from "lit";

/** The SDK's English catalog, for a test that draws a part with no services provider. */
export const ENGLISH_MESSAGES: MessageCatalog = createMessageCatalog(
  "en-US",
  EN_US_CATALOG,
);

const mounted: Element[] = [];

/**
 * Adds a Lit element to the page and waits for its first render. Test support:
 * nothing in the package's entry point imports it.
 */
export async function mountElement<T extends LitElement>(
  element: T,
): Promise<T> {
  document.body.append(element);
  mounted.push(element);
  await element.updateComplete;
  return element;
}

/** Removes every element {@link mountElement} added. Call it after each test. */
export function unmountElements(): void {
  for (const element of mounted.splice(0)) {
    element.remove();
  }
}
