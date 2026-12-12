// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createElementClass,
  DEFINITION_MARKER,
  ELEMENT_MARKER,
  SERVICES_ELEMENT_MARKER,
} from "./createElementClass";
import type { ElementDrawing, MapCairnMapElementClass } from "./elementTypes";
import { MapCairnError } from "./MapCairnError";

/** The names this accepts: lower case, starting with a letter, with a hyphen in it. */
const ELEMENT_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

/** The names the platform keeps for itself, which no custom element may take. */
const RESERVED_NAMES = [
  "annotation-xml",
  "color-profile",
  "font-face",
  "font-face-src",
  "font-face-uri",
  "font-face-format",
  "font-face-name",
  "missing-glyph",
];

/**
 * The id the bundle's definition stamps on its class, which the published
 * bundles share: a stable id, not the name of a function, so it stays as it is.
 * A class that names none is an earlier release's bundle, which was then the
 * only definition.
 */
const BUNDLE_DEFINITION = "defineMapElement from @mapcairn/sdk/browser";

/** A definition as a person reads it in an error: the bundle by the name of the function it exports. */
function displayed(definition: string): string {
  return definition === BUNDLE_DEFINITION
    ? "defineMapCairnElement from @mapcairn/sdk/browser"
    : definition;
}

/**
 * The class already registered under `name`, when this definition made it.
 *
 * @throws MapCairnError when another element or another definition has the name.
 */
function sameDefinition(
  existing: CustomElementConstructor,
  name: string,
  { definition }: ElementDrawing,
): MapCairnMapElementClass {
  const marked = [ELEMENT_MARKER, SERVICES_ELEMENT_MARKER].some((marker) =>
    Reflect.has(existing, marker),
  );
  if (!marked) {
    throw new MapCairnError(
      "invalid-option",
      `"${name}" is already used by another element. Pass a different name to ${displayed(definition)}, for example "my-map".`,
    );
  }
  const registered =
    Reflect.get(existing, DEFINITION_MARKER) ?? BUNDLE_DEFINITION;
  if (registered !== definition) {
    throw new MapCairnError(
      "invalid-option",
      `"${name}" is already registered by ${displayed(registered)}, so ${displayed(definition)} cannot register it too. A page uses one of the two: remove one of the calls (importing @mapcairn/sdk/browser/element is a call of its defineMapCairnElement), or give one of them another name.`,
    );
  }
  return existing as MapCairnMapElementClass;
}

/**
 * Registers the element under `name`, over how a definition draws a map,
 * unless this definition has the name already. Where there is no browser it
 * does nothing.
 *
 * @returns The class registered under `name`, or `undefined` with no browser.
 * @throws MapCairnError when `name` is not lower case with a hyphen in it, or
 *   another element or definition has it.
 */
export function defineElement(
  name: string,
  drawing: ElementDrawing,
): MapCairnMapElementClass | undefined {
  if (
    typeof HTMLElement === "undefined" ||
    typeof customElements === "undefined"
  ) {
    return undefined;
  }
  if (!ELEMENT_NAME.test(name)) {
    throw new MapCairnError(
      "invalid-option",
      `"${name}" cannot be an element name. Use lower case letters and digits with a hyphen in the middle, for example "my-map".`,
    );
  }
  if (RESERVED_NAMES.includes(name)) {
    throw new MapCairnError(
      "invalid-option",
      `"${name}" is a reserved name that no element may take. Use another, for example "my-map".`,
    );
  }
  const existing = customElements.get(name);
  if (existing !== undefined) {
    return sameDefinition(existing, name, drawing);
  }
  const created = createElementClass(drawing);
  customElements.define(name, created);
  return created;
}
