// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { render, type TemplateResult } from "lit";
import { pageReadingDirection } from "../../src/element/readingDirection";
import {
  ARROW_U_UP_LEFT_ICON,
  COPY_ICON,
  GPS_FIX_ICON,
  INFO_ICON,
  MAP_PIN_ICON,
  TRASH_ICON,
  X_ICON,
} from "../../src/lit/icons.generated";
import type { LeafKey, LeafPart } from "../../src/lit/leafPart";
import { mountLeaf } from "../../src/lit/mountLeaf";
import type { PrivateElementTags } from "../../src/lit/privateElements";
import { buttonTemplate } from "../../src/ui/Button/buttonTemplate";
import { iconButtonTemplate } from "../../src/ui/IconButton/iconButtonTemplate";
import * as segmented from "../../src/ui/SegmentedControl/SegmentedControl.css";
import type { SegmentedControlElement } from "../../src/ui/SegmentedControl/SegmentedControlElement";
import * as slider from "../../src/ui/Slider/Slider.css";
import { statusMessagePart } from "../../src/ui/StatusMessage/statusMessagePart";
import type { StatusMessageProps } from "../../src/ui/StatusMessage/statusMessageProps";
import * as switchStyles from "../../src/ui/Switch/Switch.css";
import { visuallyHidden } from "../../src/ui/VisuallyHidden/VisuallyHidden.css";
import { COMPONENT_NAMES, type ComponentName } from "./componentNames";
import * as styles from "./fixture.css";

/** Does nothing: the demo messages stay on the page so every state stays visible. */
function keep(): undefined {
  return undefined;
}

/** Makes an element with a class and children, which may be text. */
function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string | undefined,
  ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  element.append(...children);
  return element;
}

/** One demo's way to draw again after its state, or the page's direction, changes. */
type Refresh = () => void;

/** What a demo needs from the page: the private elements' names and a way to be redrawn. */
interface Page {
  readonly tags: PrivateElementTags;
  readonly onRefresh: (refresh: Refresh) => void;
  /** Draws every demo again, as a state change does. */
  readonly redraw: Refresh;
}

/** Draws every demo again, as a state change does. */
function redraw(page: Page): void {
  page.redraw();
}

/** One labelled state of a component. */
function state(label: string, content: Node, wide = false): HTMLLIElement {
  return h(
    "li",
    wide ? styles.wideState : styles.state,
    content,
    h("span", styles.caption, label),
  );
}

/** One component's demo: an h3, what it shows, and its states. */
function demo(
  name: ComponentName,
  description: string,
  ...content: readonly Node[]
): HTMLElement {
  const element = h(
    "div",
    styles.demo,
    h("h3", styles.subTitle, name),
    h("p", styles.prose, description),
    ...content,
  );
  element.dataset.testid = `demo-${name}`;
  return element;
}

/** The list that holds a demo's states. */
function states(...items: readonly HTMLLIElement[]): HTMLUListElement {
  return h("ul", styles.states, ...items);
}

/**
 * A Lit template the interface uses (a button or an icon button), drawn in the
 * page with no box of its own, and drawn again on every refresh.
 */
function template(page: Page, build: () => TemplateResult): HTMLElement {
  const host = h("div", styles.templateHost);
  const draw = () => render(build(), host);
  draw();
  page.onRefresh(draw);
  return host;
}

/**
 * A leaf part's element, set from `props()` now and on every refresh. The
 * private element's class decides how it draws; the page only hands it data.
 */
function leaf<Key extends LeafKey, Props>(
  page: Page,
  part: LeafPart<Key, Props>,
  props: () => Props,
): HTMLElement {
  const mounted = mountLeaf(page.tags, part, props());
  page.onRefresh(() => mounted.update(props()));
  return mounted.element;
}

/** A counter for the ids the controls are labelled through. */
let nextId = 0;

/** A fresh id for one control. */
function controlId(): string {
  nextId += 1;
  return `fixture-control-${nextId}`;
}

function iconButtonDemo(page: Page): HTMLElement {
  let toggled = true;
  const options = { size: "control" } as const;
  return demo(
    "IconButton",
    "Named for its action, 48px square or 44px when compact. Pressed adds a tint and a bar, so it never relies on colour.",
    states(
      state(
        "Default",
        template(page, () =>
          iconButtonTemplate({
            ...options,
            label: "Copy coordinates",
            icon: COPY_ICON,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Pressed (toggles)",
        template(page, () =>
          iconButtonTemplate({
            ...options,
            label: "Toggle",
            icon: MAP_PIN_ICON,
            pressed: toggled,
            onClick: () => {
              toggled = !toggled;
              redraw(page);
            },
          }),
        ),
      ),
      state(
        "Expanded",
        template(page, () =>
          iconButtonTemplate({
            ...options,
            label: "Map credits",
            icon: INFO_ICON,
            expanded: true,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Busy",
        template(page, () =>
          iconButtonTemplate({
            ...options,
            label: "Locate me",
            icon: GPS_FIX_ICON,
            busy: true,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Disabled",
        template(page, () =>
          iconButtonTemplate({
            ...options,
            label: "Undo last point",
            icon: ARROW_U_UP_LEFT_ICON,
            mirrorInRtl: true,
            disabled: true,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Compact",
        template(page, () =>
          iconButtonTemplate({
            label: "Close",
            icon: X_ICON,
            size: "compact",
            onClick: keep,
          }),
        ),
      ),
    ),
  );
}

function buttonDemo(page: Page): HTMLElement {
  return demo(
    "Button",
    "A text button, at least 48px tall. Busy keeps the label, so the name never changes. Disabled stays focusable so its name can still be found.",
    states(
      state(
        "Primary",
        template(page, () =>
          buttonTemplate({
            variant: "primary",
            label: "Drop pin",
            icon: MAP_PIN_ICON,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Secondary",
        template(page, () =>
          buttonTemplate({
            variant: "secondary",
            label: "Copy link",
            icon: COPY_ICON,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Quiet",
        template(page, () =>
          buttonTemplate({
            variant: "quiet",
            label: "Clear",
            icon: TRASH_ICON,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Busy",
        template(page, () =>
          buttonTemplate({
            variant: "primary",
            label: "Searching",
            busy: true,
            onClick: keep,
          }),
        ),
      ),
      state(
        "Disabled",
        template(page, () =>
          buttonTemplate({
            variant: "primary",
            label: "Delete pin",
            icon: TRASH_ICON,
            disabled: true,
            onClick: keep,
          }),
        ),
      ),
    ),
  );
}

/** A status message, drawn as a leaf part. */
function statusMessage(
  page: Page,
  props: () => StatusMessageProps,
): HTMLElement {
  return leaf(page, statusMessagePart, props);
}

function statusMessageDemo(page: Page): HTMLElement {
  let dismissals = 0;
  let retries = 0;
  const infoCaption = h("span", styles.caption);
  const errorCaption = h("span", styles.caption);
  const captions = () => {
    infoCaption.textContent = `Info, dismissed ${dismissals} times`;
    errorCaption.textContent = `Error, with an action, used ${retries} times`;
  };
  captions();
  page.onRefresh(captions);
  const wide = (caption: HTMLElement, content: Node) =>
    h("li", styles.wideState, content, caption);
  return demo(
    "StatusMessage",
    "An icon, text and a dismiss button, so the kind is never shown by colour alone. Info and success are polite status messages; an error is an alert. Dismissing only counts here, so every state stays on the page.",
    states(
      wide(
        infoCaption,
        statusMessage(page, () => ({
          className: styles.fullWidth,
          variant: "info",
          dismissLabel: "Dismiss",
          onDismiss: () => {
            dismissals += 1;
            redraw(page);
          },
          children: "Copied the coordinates.",
        })),
      ),
      state(
        "Success",
        statusMessage(page, () => ({
          className: styles.fullWidth,
          variant: "success",
          dismissLabel: "Dismiss",
          onDismiss: keep,
          children: "Pin dropped at the map centre.",
        })),
        true,
      ),
      wide(
        errorCaption,
        statusMessage(page, () => ({
          className: styles.fullWidth,
          variant: "error",
          dismissLabel: "Dismiss",
          onDismiss: keep,
          action: {
            label: "Retry",
            onClick: () => {
              retries += 1;
              redraw(page);
            },
          },
          children: "Search is not responding.",
        })),
      ),
    ),
  );
}

/** What {@link switchPart} sets the switch from. */
interface SwitchPartProps {
  readonly label: string;
  readonly description?: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly id: string;
  readonly onCheckedChange: (checked: boolean) => void;
}

/** The private switch as a leaf part. */
const switchPart: LeafPart<"switch", SwitchPartProps> = {
  element: "switch",
  className: `${switchStyles.row} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.description = props.description;
    control.checked = props.checked;
    control.disabled = props.disabled;
    control.controlId = props.id;
    control.setChecked = props.onCheckedChange;
  },
};

/** What {@link sliderPart} sets the slider from. */
interface SliderPartProps {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly formatValue: (value: number) => string;
  readonly disabled: boolean;
  readonly direction: ReadingDirection;
  readonly id: string;
  readonly onValueChange: (value: number) => void;
}

/** The private slider as a leaf part. */
const sliderPart: LeafPart<"slider", SliderPartProps> = {
  element: "slider",
  className: `${slider.root} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.min = props.min;
    control.max = props.max;
    control.step = props.step;
    control.value = props.value;
    control.formatValue = props.formatValue;
    control.disabled = props.disabled;
    control.direction = props.direction;
    control.controlId = props.id;
    control.setValue = props.onValueChange;
  },
};

/** What {@link segmentedPart} sets the segmented control from. */
interface SegmentedPartProps {
  readonly label: string;
  readonly options: SegmentedControlElement["options"];
  readonly value: string;
  readonly disabled: boolean;
  readonly direction: ReadingDirection;
  readonly onChoose: (value: string) => void;
}

/** The private segmented control as a leaf part. */
const segmentedPart: LeafPart<"segmented", SegmentedPartProps> = {
  element: "segmented",
  className: `${segmented.group} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.options = props.options;
    control.value = props.value;
    control.disabled = props.disabled;
    control.direction = props.direction;
    control.choose = props.onChoose;
  },
};

function switchDemo(page: Page): HTMLElement {
  let example = false;
  let zoom = true;
  const row = (
    label: string,
    caption: string,
    props: {
      readonly description?: string;
      readonly checked: () => boolean;
      readonly set: (checked: boolean) => void;
      readonly disabled?: boolean;
    },
  ) => {
    const id = controlId();
    return state(
      caption,
      leaf(page, switchPart, () => ({
        label,
        description: props.description,
        checked: props.checked(),
        disabled: props.disabled ?? false,
        id,
        onCheckedChange: (checked) => {
          props.set(checked);
          redraw(page);
        },
      })),
      true,
    );
  };
  return demo(
    "Switch",
    "On is shown three ways: the thumb moves, the track fills and the thumb carries a tick.",
    states(
      row("Example option", "Off", {
        checked: () => example,
        set: (checked) => {
          example = checked;
        },
      }),
      row("Show zoom buttons", "On, with a description", {
        description: "Pinch and the plus and minus keys always work.",
        checked: () => zoom,
        set: (checked) => {
          zoom = checked;
        },
      }),
      row("Remember the view", "Disabled, off", {
        checked: () => false,
        set: keep,
        disabled: true,
      }),
      row("Use metric units", "Disabled, on", {
        checked: () => true,
        set: keep,
        disabled: true,
      }),
    ),
  );
}

/** Formats a percentage for the slider demos. */
function percent(value: number): string {
  return `${value}%`;
}

function sliderDemo(page: Page): HTMLElement {
  let opacity = 60;
  const row = (
    label: string,
    caption: string,
    value: () => number,
    set: (value: number) => void,
    disabled: boolean,
  ) => {
    const id = controlId();
    return state(
      caption,
      leaf(page, sliderPart, () => ({
        label,
        min: 0,
        max: 100,
        step: 5,
        value: value(),
        formatValue: percent,
        disabled,
        direction: pageReadingDirection.getSnapshot(),
        id,
        onValueChange: (next) => {
          set(next);
          redraw(page);
        },
      })),
      true,
    );
  };
  return demo(
    "Slider",
    "A single-thumb slider with a visible label and value. Arrow keys, Home, End, Page Up and Page Down move it, and the value is announced as text.",
    states(
      row(
        "Overlay opacity",
        "Default",
        () => opacity,
        (value) => {
          opacity = value;
        },
        false,
      ),
      row("Label size", "Disabled", () => 40, keep, true),
    ),
  );
}

function segmentedControlDemo(page: Page): HTMLElement {
  let units = "metric";
  const row = (
    label: string,
    caption: string,
    options: SegmentedControlElement["options"],
    value: () => string,
    set: (value: string) => void,
    disabled: boolean,
  ) =>
    state(
      caption,
      leaf(page, segmentedPart, () => ({
        label,
        options,
        value: value(),
        disabled,
        direction: pageReadingDirection.getSnapshot(),
        onChoose: (next) => {
          set(next);
          redraw(page);
        },
      })),
      true,
    );
  return demo(
    "SegmentedControl",
    "One choice from a few, all shown at once. One tab stop; arrow keys move between options. The selection is filled and carries a check.",
    states(
      row(
        "Units",
        "Default",
        [
          { value: "metric", label: "Metric" },
          { value: "imperial", label: "Imperial" },
        ],
        () => units,
        (value) => {
          units = value;
        },
        false,
      ),
      row(
        "Distance units",
        "Disabled",
        [
          { value: "km", label: "Kilometres" },
          { value: "mi", label: "Miles" },
        ],
        () => "km",
        keep,
        true,
      ),
    ),
  );
}

function visuallyHiddenDemo(): HTMLElement {
  return demo(
    "VisuallyHidden",
    "The one way to give screen readers text that is not shown. The line below reads 12.4 km on screen; a screen reader also hears that it is the distance along the measured line.",
    h(
      "p",
      styles.figures,
      "12.4 km",
      h("span", visuallyHidden, " along the measured line"),
    ),
  );
}

/** The demo of each primitive. */
const DEMOS: Readonly<Record<ComponentName, (page: Page) => HTMLElement>> = {
  IconButton: iconButtonDemo,
  Button: buttonDemo,
  StatusMessage: statusMessageDemo,
  Switch: switchDemo,
  Slider: sliderDemo,
  SegmentedControl: segmentedControlDemo,
  VisuallyHidden: visuallyHiddenDemo,
};

/** A page that redraws its demos when the reading direction changes, and a way to stop that. */
function createPage(tags: PrivateElementTags): {
  readonly page: Page;
  readonly dispose: () => void;
} {
  const refreshers: Refresh[] = [];
  const page: Page = {
    tags,
    onRefresh: (refresh) => refreshers.push(refresh),
    redraw: () => {
      for (const refresh of refreshers) {
        refresh();
      }
    },
  };
  return { page, dispose: pageReadingDirection.subscribe(page.redraw) };
}

/**
 * Every primitive, in every state it has, as plain DOM. A state change redraws
 * every demo, and so does a change of the page's reading direction.
 *
 * @param tags The names the private elements were defined under, once loaded.
 */
export function componentStates(tags: PrivateElementTags): HTMLElement[] {
  const { page } = createPage(tags);
  return COMPONENT_NAMES.map((name) => DEMOS[name](page));
}

/** One primitive's demo and the way to release what it listens to. */
export interface ComponentDemo {
  readonly element: HTMLElement;
  /** Stops the demo redrawing when the reading direction changes. */
  readonly dispose: () => void;
}

/**
 * One primitive's demo, for a page that shows them one at a time (the
 * Storybook workbench). It draws the same states as {@link componentStates}.
 *
 * @param name The primitive to draw.
 * @param tags The names the private elements were defined under, once loaded.
 */
export function componentDemo(
  name: ComponentName,
  tags: PrivateElementTags,
): ComponentDemo {
  const { page, dispose } = createPage(tags);
  return { element: DEMOS[name](page), dispose };
}
