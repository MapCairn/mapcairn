// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageStore, Services } from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";

/** The tag of the map element. */
const MAP_ELEMENT_TAG = "mapcairn-map";

/** What {@link createHostMapElement} builds the element from. */
export interface HostMapElementDeps {
  readonly document: Document;
  /** The services the host built, which the element draws over. */
  readonly services: Services;
  /** The host's one message store, so one language is in use across the page. */
  readonly messageStore: MessageStore;
  /** Defines the element (`defineMapCairnElement`), before the first one is made. */
  readonly defineElement: () => void;
}

/** What one page gives its map element besides the host's services. */
export interface HostMapElementOptions {
  /** HTML attributes. `true` writes a boolean attribute, and `false` and `undefined` write none. */
  readonly attributes?: Readonly<
    Record<string, string | number | boolean | undefined>
  >;
  /** Properties that take objects: the host's words, links and tour as plain data. */
  readonly properties?: Partial<MapCairnMapElement>;
  /** A class for the element, from the page's stylesheet. */
  readonly className?: string;
}

/** The reading direction the page has, as `<html dir>` says it. */
function pageDirection(doc: Document): "ltr" | "rtl" {
  return doc.documentElement.dir === "rtl" ? "rtl" : "ltr";
}

/**
 * Makes a `<mapcairn-map>` over the host's services and message store, ready to
 * be put in the page. The page owns the reading direction (`followHostLanguage`
 * writes it from the language), so the element is given the page's and kept in
 * step with it, and writes none of its own.
 *
 * @remarks The element is defined first and its properties are set before it is
 *   in the page, so it draws from them when it connects. It is made in the
 *   browser only: it draws from stored settings and device preferences the
 *   server cannot know.
 */
export function createHostMapElement(
  { document: doc, services, messageStore, defineElement }: HostMapElementDeps,
  { attributes = {}, properties = {}, className }: HostMapElementOptions = {},
): MapCairnMapElement {
  defineElement();
  const element = doc.createElement(MAP_ELEMENT_TAG) as MapCairnMapElement;
  if (className !== undefined) {
    element.className = className;
  }
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) {
      element.setAttribute(name, "");
    } else if (value !== false && value !== undefined) {
      element.setAttribute(name, String(value));
    }
  }
  const followDirection = (): void =>
    element.setAttribute("dir", pageDirection(doc));
  followDirection();
  new MutationObserver(followDirection).observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["dir"],
  });
  Object.assign(element, { ...properties, services, messageStore });
  return element;
}
