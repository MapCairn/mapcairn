// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, type PropertyDeclarations } from "lit";
import {
  ARROW_U_UP_LEFT_ICON,
  CROSSHAIR_ICON,
  TRASH_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import { group } from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { surface } from "../../ui/Surface/Surface.css";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import {
  actions,
  hint,
  modes,
  readout,
  root,
  row,
  toolbar,
} from "./MeasureToolbar.css";
import type { MeasureToolbarContent } from "./measureToolbarContent";
import type { MeasureMode } from "./measureView";

/**
 * The measure toolbar, drawn as a private element: a `section` landmark that
 * holds a `toolbar` of a Distance or Area switch, the running total, buttons to
 * add a point at the map centre, undo and clear, Done, and the hint. The switch
 * is a private element of this copy of the package, made once by its name and
 * drawn by this element's template. It draws a microtask after this element's
 * own nodes, so `flush()` alone does not give a parent its buttons.
 *
 * It holds no copy and does no measuring: its parent hands it the words
 * (`measureToolbarContent`), the chosen mode, the total as text and whether
 * there are no points yet, and is told by the callback properties what a person
 * did. It never changes the mode itself. Once drawn it moves focus to its first
 * button, because the person has just chosen Measure.
 */
export class MeasureToolbarElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    mode: { attribute: false },
    readout: { attribute: false },
    empty: { attribute: false },
    direction: { attribute: false },
  };

  /** Every word of the toolbar. */
  declare content: MeasureToolbarContent;
  /** The chosen mode. */
  declare mode: MeasureMode;
  /** The total as text in the chosen units, for example "1.25 km". */
  declare readout: string;
  /** Whether there are no points yet, which disables undo and clear. */
  declare empty: boolean;
  /** The page's reading direction, which the switch's arrow keys follow. */
  declare direction: "ltr" | "rtl";

  /** Called with the mode a person picked. */
  setMode: ((mode: MeasureMode) => void) | undefined = undefined;
  /** Called by the button that adds a point at the map centre. */
  addPoint: (() => void) | undefined = undefined;
  /** Called by undo, unless there are no points. */
  undo: (() => void) | undefined = undefined;
  /** Called by clear, unless there are no points. */
  clear: (() => void) | undefined = undefined;
  /** Called by Done. */
  done: (() => void) | undefined = undefined;

  readonly #modes = this.#modeSwitch();
  /** What had focus as this element joined the page, before any parent effect or later action moved it. */
  #focusedOnConnection: Element | null = null;

  constructor() {
    super();
    this.content = {
      landmarkName: "",
      label: "",
      modes: [],
      total: "",
      addPoint: "",
      undo: "",
      clear: "",
      done: "",
      hint: "",
    };
    this.mode = "distance";
    this.readout = "";
    this.empty = true;
    this.direction = "ltr";
  }

  protected override willUpdate(): void {
    const control = this.#modes;
    control.label = this.content.label;
    control.options = this.content.modes;
    control.value = this.mode;
    control.direction = this.direction;
  }

  override connectedCallback(): void {
    this.#focusedOnConnection = document.activeElement;
    super.connectedCallback();
  }

  protected override firstUpdated(): void {
    void this.#focusFirstButton();
  }

  protected override render(): unknown {
    const { content } = this;
    return html`<section
      aria-label=${content.landmarkName}
      class=${root}
      data-chrome="measure-toolbar"
    >
      <div
        role="toolbar"
        aria-label=${content.label}
        class=${`${surface({ variant: "floating", radius: "control" })} ${toolbar}`}
        data-testid="measure-toolbar"
      >
        <div class=${row}>
          ${this.#modes}
          <p class=${readout}><span class=${visuallyHidden}>${content.total} </span><span data-testid="measure-readout"><bdi>${this.readout}</bdi></span></p>
        </div>
        <div class=${row}>
          <div class=${actions}>
            ${iconButtonTemplate({
              label: content.addPoint,
              icon: CROSSHAIR_ICON,
              size: "control",
              testId: "measure-add-point",
              onClick: () => this.addPoint?.(),
            })}
            ${iconButtonTemplate({
              label: content.undo,
              icon: ARROW_U_UP_LEFT_ICON,
              size: "control",
              mirrorInRtl: true,
              disabled: this.empty,
              testId: "measure-undo",
              onClick: () => this.undo?.(),
            })}
            ${iconButtonTemplate({
              label: content.clear,
              icon: TRASH_ICON,
              size: "control",
              disabled: this.empty,
              testId: "measure-clear",
              onClick: () => this.clear?.(),
            })}
          </div>
          ${buttonTemplate({
            variant: "primary",
            label: content.done,
            testId: "measure-done",
            onClick: () => this.done?.(),
          })}
        </div>
        <p class=${hint}>${content.hint}</p>
      </div>
    </section>`;
  }

  /** The mode switch of this copy of the package, reporting through `choose`. */
  #modeSwitch(): SegmentedControlElement {
    const control = document.createElement(
      defineSegmentedControl(),
    ) as SegmentedControlElement;
    control.className = `${group} ${modes}`;
    control.setAttribute("data-testid", "measure-mode");
    control.itemTestId = "measure-mode";
    control.choose = (value) => this.setMode?.(value as MeasureMode);
    return control;
  }

  /**
   * Focus goes to the first button once the switch has drawn its own, unless
   * something has taken focus since the element joined the page: a parent that
   * returns focus to the control that opened a surface does so as it commits,
   * and a person may have moved on while the elements loaded. Neither is
   * overruled.
   */
  async #focusFirstButton(): Promise<void> {
    await this.#modes.updateComplete;
    if (document.activeElement !== this.#focusedOnConnection) {
      return;
    }
    this.querySelector("button")?.focus();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineMeasureToolbar(): string {
  tag ??= defineUnderFreeName("measure", MeasureToolbarElement);
  return tag;
}
