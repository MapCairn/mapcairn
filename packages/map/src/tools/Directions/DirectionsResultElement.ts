// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult,
} from "lit";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { isolateTemplate } from "../../ui/Isolate/isolateTemplate";
import { slotParts } from "../../ui/Isolate/slotParts";
import { figures, hint, legList, result } from "./Directions.css";
import type {
  AreaResultContent,
  ResultContent,
  RouteResultContent,
  SlottedText,
} from "./directionsContent";

/**
 * A sentence with each of its figures in an isolate, so the figure keeps its
 * order inside right-to-left text. `testIds` names a slot's wrapper for the
 * specs that read it. A slot with no value is left as written.
 */
function slotted(
  text: SlottedText,
  testIds: Readonly<Record<string, string>> = {},
): (string | TemplateResult)[] {
  return slotParts(text.template).map((part) => {
    if ("text" in part) {
      return part.text;
    }
    const value = text.slots[part.slot];
    if (value === undefined) {
      return `{${part.slot}}`;
    }
    const isolated = isolateTemplate(value);
    const testId = testIds[part.slot];
    return testId === undefined
      ? isolated
      : html`<span data-testid=${testId}>${isolated}</span>`;
  });
}

function routeTemplate(content: RouteResultContent): TemplateResult {
  const { legs } = content;
  return html`<div class=${result} data-testid="directions-result">
    <p class=${figures} data-testid="directions-figures">${slotted(content.figures)}</p>
    <p class=${hint}>${content.summary}</p>
    ${
      legs === null
        ? nothing
        : html`<ol class=${legList} aria-label=${legs.label}>
            ${legs.items.map((leg) => html`<li data-testid="directions-leg">${slotted(leg)}</li>`)}
          </ol>`
    }
  </div>`;
}

function areaTemplate(content: AreaResultContent): TemplateResult {
  return html`<div class=${result} data-testid="directions-result">
    <p class=${figures} data-testid="directions-figures">${slotted(content.figures)}</p>
    <p>${slotted(content.reach, { area: "directions-area" })}</p>
  </div>`;
}

/**
 * The directions result card, drawn as a private element: the headline
 * figures of a route or a travel time area, and then how the route was found
 * and its legs, or how big the area is. Every figure is in an isolate.
 *
 * It holds no copy and no directions state: its parent hands it the words
 * (`resultContent`) and draws it again with new content when the result
 * changes. It reports nothing, because the card has nothing to press.
 */
export class DirectionsResultElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
  };

  /** The result in words, as `resultContent` writes it. */
  declare content: ResultContent;

  constructor() {
    super();
    this.content = {
      kind: "route",
      figures: { template: "", slots: {} },
      summary: "",
      legs: null,
    };
  }

  protected override render(): unknown {
    const { content } = this;
    return content.kind === "area"
      ? areaTemplate(content)
      : routeTemplate(content);
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineDirectionsResult(): string {
  tag ??= defineUnderFreeName("directions-result", DirectionsResultElement);
  return tag;
}
