// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { live } from "lit/directives/live.js";
import { drawIcon } from "../../lit/drawIcon";
import { CHECK_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import * as styles from "./Switch.css";

/**
 * The switch: a labelled row around a checkbox with `role="switch"`. The label
 * is a real `label` for it, so the text toggles it, and the description is the
 * control's accessible description. Space toggles it as it does any checkbox,
 * and so does Enter. The element never changes its own state: it asks its
 * parent through `setChecked`, and draws again from `checked` as the parent
 * leaves it.
 */
export class SwitchElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    label: { attribute: false },
    description: { attribute: false },
    checked: { attribute: false },
    disabled: { attribute: false },
    controlId: { attribute: false },
    testId: { attribute: false },
  };

  /** The visible label, which names the switch. */
  declare label: string;
  /** Supporting text, announced as the description. */
  declare description: string | undefined;
  declare checked: boolean;
  declare disabled: boolean;
  /** The id of the checkbox, which the label and the description point at. */
  declare controlId: string;
  /** When set, the checkbox's test id; the row's is this and `-row`. */
  declare testId: string | undefined;
  /** Called with the state the person asked for. */
  setChecked: (checked: boolean) => void = () => undefined;

  constructor() {
    super();
    this.label = "";
    this.description = undefined;
    this.checked = false;
    this.disabled = false;
    this.controlId = "";
    this.testId = undefined;
  }

  protected override willUpdate(): void {
    this.setAttribute("data-disabled", String(this.disabled));
    if (this.testId === undefined) {
      this.removeAttribute("data-testid");
      return;
    }
    this.setAttribute("data-testid", `${this.testId}-row`);
  }

  protected override render(): unknown {
    const describedBy = this.description ? `${this.controlId}-description` : "";
    return html`<div class=${styles.text}>
        <label class=${styles.label} for=${this.controlId}>${this.label}</label>
        ${
          this.description
            ? html`<span class=${styles.description} id=${describedBy}>${this.description}</span>`
            : nothing
        }
      </div>
      <span class=${styles.control}>
        <input
          type="checkbox"
          role="switch"
          class=${styles.input}
          id=${this.controlId}
          aria-describedby=${describedBy || nothing}
          data-state=${this.checked ? "checked" : "unchecked"}
          data-testid=${this.testId ?? nothing}
          ?disabled=${this.disabled}
          .checked=${live(this.checked)}
          @change=${(event: Event) => this.#change(event)}
          @keydown=${(event: KeyboardEvent) => this.#keyDown(event)}
        />
        <span class=${styles.track}
          ><span class=${styles.thumb}
            >${this.checked ? drawIcon(CHECK_ICON, styles.tick) : nothing}</span
          ></span
        >
      </span>`;
  }

  #change(event: Event): void {
    this.setChecked((event.currentTarget as HTMLInputElement).checked);
    // The browser has already flipped the box. If the parent kept the state,
    // draw it again as the parent has it.
    this.requestUpdate();
  }

  /**
   * Enter toggles too, as it did when the switch was a button. A held key
   * toggles once, and a key with a modifier is left to the browser.
   */
  #keyDown(event: KeyboardEvent): void {
    const modified = event.ctrlKey || event.metaKey || event.altKey;
    if (event.key !== "Enter" || event.repeat || modified) {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLInputElement).click();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSwitch(): string {
  tag ??= defineUnderFreeName("switch", SwitchElement);
  return tag;
}
