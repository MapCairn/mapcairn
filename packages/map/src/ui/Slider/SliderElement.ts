// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { live } from "lit/directives/live.js";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import * as styles from "./Slider.css";

/** The filled share of the track as a percentage, kept within 0 to 100. */
function fillPercent(value: number, min: number, max: number): number {
  if (max <= min) {
    return 0;
  }
  const share = ((value - min) / (max - min)) * 100;
  return Math.min(100, Math.max(0, share));
}

/**
 * The slider: a visible label and value, and a range input named by the
 * label, with the formatted value as its `aria-valuetext`. The browser's own
 * keys apply, and the value follows the page's direction. The element never
 * changes its own value: it asks its parent through `setValue`, and draws
 * again from `value` as the parent leaves it.
 */
export class SliderElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    label: { attribute: false },
    min: { attribute: false },
    max: { attribute: false },
    step: { attribute: false },
    value: { attribute: false },
    disabled: { attribute: false },
    direction: { attribute: false },
    controlId: { attribute: false },
    testId: { attribute: false },
  };

  /** The visible label, which names the slider. */
  declare label: string;
  declare min: number;
  declare max: number;
  declare step: number;
  declare value: number;
  /**
   * Turns a value into the text shown and announced. Read at render, like the
   * callbacks, and left out of `static properties`: a React parent hands a new
   * arrow function on every commit, which must not draw the slider again. The
   * text follows the next render that a label, range or value brings.
   */
  formatValue: (value: number) => string = String;
  declare disabled: boolean;
  /** The page's reading direction, which the range follows. */
  declare direction: "ltr" | "rtl";
  /** The id of the input, which the label points at. */
  declare controlId: string;
  /** When set, the element's test id; the readout's is this and `-value`. */
  declare testId: string | undefined;
  /** Called with the value the person moved to. */
  setValue: (value: number) => void = () => undefined;

  constructor() {
    super();
    this.label = "";
    this.min = 0;
    this.max = 100;
    this.step = 1;
    this.value = 0;
    this.disabled = false;
    this.direction = "ltr";
    this.controlId = "";
    this.testId = undefined;
  }

  protected override willUpdate(): void {
    this.setAttribute("dir", this.direction);
    // A computed style cannot be written as markup under the strict policy.
    this.style.setProperty(
      "--slider-fill",
      `${fillPercent(this.value, this.min, this.max)}%`,
    );
    if (this.testId === undefined) {
      this.removeAttribute("data-testid");
      return;
    }
    this.setAttribute("data-testid", this.testId);
  }

  protected override render(): unknown {
    const text = this.formatValue(this.value);
    // The value comes last: a browser rounds it to the range and step it has
    // when it is set, so `min`, `max` and `step` must already be there.
    return html`<div class=${styles.header}>
        <label class=${styles.label} for=${this.controlId}>${this.label}</label>
        <span class=${styles.value} data-testid=${this.#testId("value") ?? nothing}>${text}</span>
      </div>
      <input
        type="range"
        class=${styles.control}
        id=${this.controlId}
        min=${this.min}
        max=${this.max}
        step=${this.step}
        aria-valuetext=${text}
        data-testid=${this.#testId("track") ?? nothing}
        ?disabled=${this.disabled}
        .value=${live(String(this.value))}
        @input=${(event: Event) => this.#input(event)}
      />`;
  }

  #testId(part: string): string | undefined {
    return this.testId === undefined ? undefined : `${this.testId}-${part}`;
  }

  #input(event: Event): void {
    this.setValue(Number((event.currentTarget as HTMLInputElement).value));
    // The browser has already moved the thumb. If the parent kept the value,
    // draw it again as the parent has it.
    this.requestUpdate();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSlider(): string {
  tag ??= defineUnderFreeName("slider", SliderElement);
  return tag;
}
