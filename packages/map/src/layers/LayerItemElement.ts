// SPDX-License-Identifier: Apache-2.0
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
import { ComposedElements } from "../lit/composedElements";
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
import { nativeInput } from "../ui/NativeInput/NativeInput.css";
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
  DisclosureView,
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
 * item's own `li`: its switch, and while the layer is on, its status line and
 * its disclaimer, if it says one, and one disclosure holding its controls, key,
 * hint, list of features and save buttons (open for a person who opened it, and
 * always for a layer with a failed load). The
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
  /** Called with whether a person has opened or closed the disclosure. Never called for one that stays open. */
  setExpanded: ((expanded: boolean) => void) | undefined = undefined;

  /** Whether the disclosure was locked when it last drew, so a lock that lifts leaves it open. */
  #wasLocked = false;

  /** The switch and the controls, by what they are for. */
  readonly #composed = new ComposedElements();

  constructor() {
    super();
    this.view = null;
    this.idPrefix = "";
    this.direction = "ltr";
    this.outcome = null;
  }

  /** Resolves when this and the controls it draws have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    await this.#composed.settled();
    return done;
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    this.#composed.begin();
    const switchNode = this.#switch(view);
    if (view.details === null) {
      this.#wasLocked = false;
    }
    const details =
      view.details === null ? nothing : this.#details(view.id, view.details);
    this.#composed.end();
    return html`${switchNode}${details}`;
  }

  #switch({ name, description, enabled }: LayerItemView): SwitchElement {
    const control = this.#composed.take<SwitchElement>("enabled", defineSwitch);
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
      ${this.#status(id, details.status)}${this.#disclaimer(details.disclaimer)}${this.#disclosure(id, details)}
    </div>`;
  }

  /** The hazard note beside a warning, outside the disclosure so a closed one never hides it. */
  #disclaimer(note: string | null): unknown {
    return note === null
      ? nothing
      : html`<p class=${styles.disclaimer}>${drawIcon(WARNING_ICON, iconClass)}${note}</p>`;
  }

  /**
   * The one disclosure around the controls, key, hint, list and
   * downloads. While it is locked (a failed load) it is a plain
   * block: its summary is hidden, so there is no button, and it is open. It is
   * the same element either way, so focus inside it survives a lock lifting,
   * and it then stays open until the person closes it.
   */
  #disclosure(id: string, details: LayerDetailsView): unknown {
    const { disclosure } = details;
    if (disclosure === null) {
      return nothing;
    }
    const open = this.#openFor(disclosure);
    return html`<details
      class=${styles.disclosure}
      data-testid=${`layer-details-${id}`}
      ?open=${open}
      @toggle=${(event: Event) => this.#opened(event, disclosure, open)}
    >
      <summary
        class=${styles.listSummary}
        aria-label=${disclosure.label}
        ?hidden=${disclosure.locked}
        @click=${(event: Event) => this.#chosen(event, disclosure)}
      >${disclosure.summary}</summary>
      <div class=${styles.details}>${details.controls.map((control) => this.#layerControl(id, control))}${this.#key(id, details.key)}${
        details.hint === null
          ? nothing
          : html`<p
              class=${styles.muted}
              data-testid=${`layer-identify-hint-${id}`}
            >${details.hint}</p>`
      }${details.list === null ? nothing : this.#list(id, details.list)}${this.#saveButtons(id, details)}</div>
    </details>`;
  }

  /**
   * The browser opened or closed the disclosure itself (find in page, or a
   * link to a fragment inside it, opens it), so what is drawn no longer says
   * whether it is open: records that, so the next press closes it. A toggle
   * that only follows a draw (`open` is what was drawn) records nothing.
   */
  #opened(event: Event, disclosure: DisclosureView, drawnOpen: boolean): void {
    const details = event.currentTarget as HTMLDetailsElement;
    if (!disclosure.locked && details.open !== drawnOpen) {
      this.setExpanded?.(details.open);
    }
  }

  /**
   * A person pressed the summary: records the state they are choosing now, at
   * the click, and leaves the browser's own toggle undone, so the state the
   * parent draws is the only thing that opens or closes it. A toggle after a
   * draw in between could answer with the state that draw had just made, and a
   * draw made at the click (a microtask, before the browser's toggle) would
   * otherwise be toggled back.
   */
  #chosen(event: Event, disclosure: DisclosureView): void {
    const details = (event.currentTarget as HTMLElement).parentElement;
    if (
      disclosure.locked ||
      this.setExpanded === undefined ||
      !(details instanceof HTMLDetailsElement)
    ) {
      return;
    }
    event.preventDefault();
    this.setExpanded(!details.open);
  }

  /**
   * Whether the disclosure is drawn open. A lock that has just lifted leaves it
   * open and records that as the person's choice, so it closes only when they
   * close it.
   */
  #openFor(disclosure: DisclosureView): boolean {
    if (disclosure.locked) {
      this.#wasLocked = true;
      return true;
    }
    if (!this.#wasLocked) {
      return disclosure.open;
    }
    this.#wasLocked = false;
    if (!disclosure.open) {
      queueMicrotask(() => this.setExpanded?.(true));
    }
    return true;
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
    const control = this.#composed.take<SegmentedControlElement>(
      key,
      defineSegmentedControl,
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
    const node = this.#composed.take<SwitchElement>(
      `switch:${control.id}`,
      defineSwitch,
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
    const node = this.#composed.take<SliderElement>(
      `slider:${control.id}`,
      defineSlider,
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
        class=${nativeInput}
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
    const node = this.#composed.take<DateTimeControlElement>(
      `datetime:${control.id}`,
      defineDateTimeControl,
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
    const node = this.#composed.take<SaveFeaturesElement>(
      "save",
      defineSaveFeatures,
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
