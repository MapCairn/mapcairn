// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FeatureFileFormat } from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult,
} from "lit";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { drawIcon } from "../lit/drawIcon";
import {
  ARROW_CLOCKWISE_ICON,
  HOURGLASS_ICON,
  WARNING_ICON,
} from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { elementHost } from "../panels/Section/Section.css";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { icon as iconClass } from "../ui/Icon/Icon.css";
import { group } from "../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../ui/SegmentedControl/SegmentedControlElement";
import { root } from "../ui/Slider/Slider.css";
import { defineSlider, type SliderElement } from "../ui/Slider/SliderElement";
import { row as switchRow } from "../ui/Switch/Switch.css";
import { defineSwitch, type SwitchElement } from "../ui/Switch/SwitchElement";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import {
  type DateTimeControlElement,
  defineDateTimeControl,
} from "./DateTimeControlElement";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";
import type {
  ChoiceView,
  ControlView,
  FeatureListView,
  FeatureRowView,
  KeyView,
  LayerDetailsView,
  LayerItemView,
  SliderView,
  StatusView,
} from "./layerItemView";
import { layerKeyTemplate } from "./layerKeyTemplate";
import {
  defineSaveFeatures,
  type SaveFeaturesElement,
} from "./SaveFeaturesElement";

/** What a segmented control of the item shows and where a choice goes. */
interface Choice {
  readonly label: string;
  readonly options: readonly ChoiceView[];
  readonly value: string;
  readonly disabled: boolean;
  readonly choose: (value: string) => void;
}

/**
 * One layer in the Layers section, drawn as a private element inside the
 * item's own `li`: its switch, and while the layer is on, its status line,
 * controls, key, hint, disclaimer, list of features and save buttons. The
 * controls are private elements of this copy of the package, made once for
 * each control by the names their `define` functions gave it, and drawn by
 * this element's template, so a control keeps its focus and its state while
 * the layer's view changes. `updateComplete` waits for the ones it is drawing.
 *
 * It holds no copy, reads no layers state and makes no decision: every word
 * and choice is in `view`, which the parent looks up, and a person's action
 * reaches the parent through the callback properties. Turning the layer off
 * takes its controls off the page, so each starts afresh when it is turned on.
 */
export class LayerItemElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
    idPrefix: { attribute: false },
    direction: { attribute: false },
    outcome: { attribute: false },
  };

  /** What the layer says, or null before the parent has handed it over. */
  declare view: LayerItemView | null;
  /** An id unique on the page, which the ids of the controls and the hatching patterns are made from. */
  declare idPrefix: string;
  /** The page's reading direction, which the slider and segmented controls follow. */
  declare direction: "ltr" | "rtl";
  /** What happened to the last save, written beside the buttons; null before there has been one. */
  declare outcome: string | null;

  /** Called with the state a person asked the layer's switch to take. */
  setEnabled: ((enabled: boolean) => void) | undefined = undefined;
  /** Called when a person presses Try again. */
  retry: (() => void) | undefined = undefined;
  /** Called with a control's id and the value a person chose for it. */
  setControl: ((controlId: string, value: string) => void) | undefined =
    undefined;
  /** Called with a date and time control's id and each day typed into it, valid or not. */
  changeDay: ((controlId: string, day: string) => void) | undefined = undefined;
  /** Called with the id of the sort a person chose. */
  setSort: ((sortId: string) => void) | undefined = undefined;
  /** Called with the position, in the list's sort order, of the row a person pressed. */
  show: ((index: number) => void) | undefined = undefined;
  /** Called when a person asks for every row of the list. */
  showAll: (() => void) | undefined = undefined;
  /** Called with the file type of the save button a person pressed. */
  save: ((type: FeatureFileFormat) => void) | undefined = undefined;

  readonly #enabled = this.#make<SwitchElement>(defineSwitch());
  /** The controls this element made, by what they are for, so a render finds the same one again. */
  readonly #controls = new Map<string, PrivateElement>();
  /** The ones the last render drew. */
  #drawn: PrivateElement[] = [];

  constructor() {
    super();
    this.view = null;
    this.idPrefix = "";
    this.direction = "ltr";
    this.outcome = null;
  }

  /**
   * Draws this and then the controls it composes, at once. The React part
   * calls it as it commits, and the item's switch and controls are the
   * item's own controls, so they must be there when it returns, as they would
   * with markup of React's own: a person's turn-on, and the focus left on the
   * switch, are in the same commit as the controls it brings.
   */
  override flush(): void {
    super.flush();
    for (const control of [this.#enabled, ...this.#drawn]) {
      if (control.isConnected) {
        control.flush();
      }
    }
  }

  /** Resolves when this and the controls it draws have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    const drawn = [this.#enabled, ...this.#drawn].filter(
      (control) => control.isConnected,
    );
    await Promise.all(drawn.map((control) => control.updateComplete));
    return done;
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    this.#drawn = [];
    const switchNode = this.#switch(view);
    const details =
      view.details === null ? nothing : this.#details(view.id, view.details);
    this.#forgetUndrawn();
    return html`${switchNode}${details}`;
  }

  #make<T extends HTMLElement>(name: string): T {
    return document.createElement(name) as T;
  }

  /** The control for `key`, made when it is first needed and the same node after, and noted as drawn. */
  #control<T extends PrivateElement>(key: string, name: string): T {
    let control = this.#controls.get(key) as T | undefined;
    if (control === undefined) {
      control = this.#make<T>(name);
      this.#controls.set(key, control);
    }
    this.#drawn.push(control);
    return control;
  }

  /** Lets go of a control the last render did not draw, so it starts afresh when it comes back. */
  #forgetUndrawn(): void {
    for (const [key, control] of this.#controls) {
      if (!this.#drawn.includes(control)) {
        this.#controls.delete(key);
      }
    }
  }

  #switch({ name, description, enabled }: LayerItemView): SwitchElement {
    const control = this.#enabled;
    control.className = switchRow;
    control.label = name;
    control.description = description;
    control.checked = enabled;
    control.controlId = `${this.idPrefix}-enabled`;
    control.setChecked = (on) => this.setEnabled?.(on);
    return control;
  }

  #details(id: string, details: LayerDetailsView): TemplateResult {
    return html`<div class=${styles.details}>
      ${this.#status(id, details.status)}${details.controls.map((control) => this.#layerControl(id, control))}${this.#key(id, details.key)}${
        details.hint === null
          ? nothing
          : html`<p
              class=${styles.muted}
              data-testid=${`layer-identify-hint-${id}`}
            >${details.hint}</p>`
      }${
        details.disclaimer === null
          ? nothing
          : html`<p class=${styles.disclaimer}>${drawIcon(WARNING_ICON, iconClass)}${details.disclaimer}</p>`
      }${details.list === null ? nothing : this.#list(id, details.list)}${this.#saveButtons(id, details)}
    </div>`;
  }

  #status(id: string, status: StatusView | null): unknown {
    if (status === null) {
      return nothing;
    }
    const testId = `layer-status-${id}`;
    switch (status.kind) {
      case "plain":
        return html`<p class=${styles.status} data-testid=${testId}>${status.text}</p>`;
      case "waiting":
        return html`<p class=${styles.status} data-testid=${testId}><span class=${styles.statusWaiting}>${drawIcon(HOURGLASS_ICON, iconClass)}${status.text}</span></p>`;
      case "problem":
        return html`<p class=${styles.status} data-testid=${testId}><span class=${styles.statusError}>${drawIcon(WARNING_ICON, iconClass)}${status.text}</span></p>`;
      case "error":
        return html`<div class=${styles.status} data-testid=${testId}><span class=${styles.statusError}>${drawIcon(WARNING_ICON, iconClass)}${status.text}</span>${buttonTemplate(
          {
            variant: "secondary",
            label: status.tryAgain,
            icon: ARROW_CLOCKWISE_ICON,
            testId: `layer-retry-${id}`,
            onClick: () => this.retry?.(),
          },
        )}</div>`;
    }
  }

  #key(id: string, key: KeyView | null): unknown {
    if (key === null) {
      return nothing;
    }
    return layerKeyTemplate({
      entries: key.entries,
      label: key.label,
      testId: `layer-legend-${id}`,
      patternPrefix: `${hatchPrefix(this.idPrefix)}-key`,
    });
  }

  /** One control of the layer: a wrapper that carries its test id around the element, or the input itself. */
  #layerControl(id: string, control: ControlView): unknown {
    const testId = `layer-control-${id}-${control.id}`;
    switch (control.kind) {
      case "segmented":
        return html`<div data-testid=${testId}>${this.#segmented(
          `segmented:${control.id}`,
          {
            ...control,
            choose: (value) => this.setControl?.(control.id, value),
          },
        )}</div>`;
      case "switch":
        return html`<div data-testid=${testId}>${this.#controlSwitch(control)}</div>`;
      case "date":
        return this.#date(testId, control);
      case "datetime":
        return this.#dateTime(testId, control);
      case "slider":
        return html`<div data-testid=${testId}>${this.#slider(control)}</div>`;
    }
  }

  #segmented(key: string, choice: Choice): SegmentedControlElement {
    const control = this.#control<SegmentedControlElement>(
      key,
      defineSegmentedControl(),
    );
    control.className = group;
    control.label = choice.label;
    control.options = choice.options;
    control.value = choice.value;
    control.disabled = choice.disabled;
    control.direction = this.direction;
    control.choose = choice.choose;
    return control;
  }

  #controlSwitch(
    control: Extract<ControlView, { kind: "switch" }>,
  ): SwitchElement {
    const node = this.#control<SwitchElement>(
      `switch:${control.id}`,
      defineSwitch(),
    );
    node.className = switchRow;
    node.label = control.label;
    node.description = control.description;
    node.checked = control.checked;
    node.disabled = control.disabled;
    node.controlId = `${this.idPrefix}-control-${control.id}`;
    node.setChecked = (checked) =>
      this.setControl?.(control.id, String(checked));
    return node;
  }

  #slider(control: SliderView): SliderElement {
    const node = this.#control<SliderElement>(
      `slider:${control.id}`,
      defineSlider(),
    );
    node.className = root;
    node.label = control.label;
    node.min = control.min;
    node.max = control.max;
    node.step = control.step;
    node.value = control.value;
    node.formatValue = control.format;
    node.disabled = control.disabled;
    node.direction = this.direction;
    node.controlId = `${this.idPrefix}-control-${control.id}`;
    node.setValue = (next) =>
      this.setControl?.(control.id, control.report(next));
    return node;
  }

  #date(
    testId: string,
    control: Extract<ControlView, { kind: "date" }>,
  ): TemplateResult {
    return html`<label class=${styles.field}>${control.label}<input
        type="date"
        class=${styles.dateInput}
        min=${control.min}
        max=${control.max}
        .value=${live(control.value)}
        ?disabled=${control.disabled}
        data-testid=${testId}
        @input=${(event: Event) => this.#pickDay(control.id, event)}
      /></label>`;
  }

  /** An emptied date input is not a day: it reports nothing and shows the layer's day again. */
  #pickDay(controlId: string, event: Event): void {
    const day = (event.target as HTMLInputElement).value;
    if (day !== "") {
      this.setControl?.(controlId, day);
    }
    this.requestUpdate();
  }

  #dateTime(
    testId: string,
    control: Extract<ControlView, { kind: "datetime" }>,
  ): DateTimeControlElement {
    const node = this.#control<DateTimeControlElement>(
      `datetime:${control.id}`,
      defineDateTimeControl(),
    );
    node.className = elementHost;
    node.content = control.content;
    node.disabled = control.disabled;
    node.controlId = `${this.idPrefix}-control-${control.id}`;
    node.testId = testId;
    node.changeDay = (day) => this.changeDay?.(control.id, day);
    node.changeTime = (slot) => this.setControl?.(control.id, slot);
    return node;
  }

  #list(id: string, list: FeatureListView): TemplateResult {
    return html`<details
      class=${styles.featureList}
      data-testid=${`layer-list-${id}`}
    >
      <summary class=${styles.listSummary}>${list.summary}</summary>
      ${
        list.sorts === null
          ? nothing
          : this.#segmented("sort", {
              label: list.sortLabel,
              options: list.sorts,
              value: list.sortId,
              disabled: false,
              choose: (sortId) => this.setSort?.(sortId),
            })
      }
      <ul class=${styles.rows}>
        ${repeat(
          list.rows,
          ({ key }) => key,
          (row, index) => this.#row(list, row, index),
        )}
      </ul>
      ${
        list.more === null
          ? nothing
          : buttonTemplate({
              variant: "quiet",
              label: list.more,
              onClick: () => this.showAll?.(),
            })
      }
    </details>`;
  }

  /** One feature: its glyph, its title and second line, and the words that say it shows on the map. */
  #row(
    list: FeatureListView,
    { title, secondary, glyph }: FeatureRowView,
    index: number,
  ): TemplateResult {
    return html`<li class=${styles.rowItem}>
      <button
        type="button"
        class=${styles.row}
        data-testid="layer-list-row"
        @click=${() => this.show?.(index)}
      >${glyphTemplate(glyph, `${hatchPrefix(this.idPrefix)}-row-${index}`)}<span class=${styles.rowText}><span class=${styles.rowTitle}><bdi>${title}</bdi></span>${
        secondary === null
          ? nothing
          : html`<span class=${styles.rowSecondary}><bdi>${secondary}</bdi></span>`
      }</span><span class=${visuallyHidden}>, ${list.showOnMap}</span></button>
    </li>`;
  }

  #saveButtons(id: string, { save }: LayerDetailsView): unknown {
    if (save === null) {
      return nothing;
    }
    const node = this.#control<SaveFeaturesElement>(
      "save",
      defineSaveFeatures(),
    );
    node.className = elementHost;
    node.layerId = id;
    node.content = save;
    node.outcome = this.outcome;
    node.save = (type) => this.save?.(type);
    return node;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineLayerItem(): string {
  tag ??= defineUnderFreeName("layer-item", LayerItemElement);
  return tag;
}
