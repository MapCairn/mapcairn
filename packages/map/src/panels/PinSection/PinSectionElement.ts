// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { MAP_PIN_AREA_ICON, MAP_PIN_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { SectionElement } from "../Section/SectionElement";
import { sectionTemplate } from "../Section/sectionTemplate";
import type { PinSectionContent } from "./pinSectionContent";

/**
 * The Pin section, drawn as a private element: a `section` named by its
 * heading, a button that drops a pin at the centre of the map and, while a pin
 * is on the map, a button that shows its card. The card replaces the panel's
 * content (`PinCardElement`), so the section holds none. It holds no copy:
 * every word of `content` is looked up by its parent.
 */
export class PinSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    hasPin: { attribute: false },
  };

  /** The section's words. */
  declare content: PinSectionContent;
  /** Whether a pin is on the map. */
  declare hasPin: boolean;

  /** Called when a person presses Drop pin at map centre. */
  dropPin: (() => void) | undefined = undefined;
  /** Called when a person presses Show dropped pin. */
  showPin: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.content = { title: "", drop: "", show: "" };
    this.hasPin = false;
  }

  protected override render(): unknown {
    const { content } = this;
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: content.title,
      testId: "sheet-section-pin",
      content: html`${buttonTemplate({
        variant: "secondary",
        label: content.drop,
        icon: MAP_PIN_ICON,
        testId: "drop-pin-button",
        onClick: () => this.dropPin?.(),
      })}${
        this.hasPin
          ? buttonTemplate({
              variant: "secondary",
              label: content.show,
              icon: MAP_PIN_AREA_ICON,
              testId: "show-pin-button",
              onClick: () => this.showPin?.(),
            })
          : nothing
      }`,
    });
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function definePinSection(): string {
  tag ??= defineUnderFreeName("pin", PinSectionElement);
  return tag;
}
