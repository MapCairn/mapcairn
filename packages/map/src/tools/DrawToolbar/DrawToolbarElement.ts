// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import type { DrawKeyEvent, DrawKind } from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { refreshScrollEdges, watchScrollEdges } from "../../chrome/scrollEdges";
import { drawIcon } from "../../lit/drawIcon";
import { FocusClaim } from "../../lit/focusClaim";
import {
  ARROW_U_UP_LEFT_ICON,
  ARROW_U_UP_RIGHT_ICON,
  CARET_LEFT_ICON,
  CARET_RIGHT_ICON,
  CHECK_ICON,
  CROSSHAIR_ICON,
  SHAPES_ICON,
  TRASH_ICON,
  WARNING_ICON,
  X_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import { group as segmentedGroup } from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { surface } from "../../ui/Surface/Surface.css";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import * as styles from "./DrawToolbar.css";
import type { DrawGroupKind, DrawToolbarContent } from "./drawToolbarContent";

/** The keys the selected shape's group handles itself, because its buttons do not use them. */
const GROUP_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Delete",
  "Backspace",
  "[",
  "]",
]);

/** How much one press of Larger radius grows a circle; Smaller radius divides by it. */
const RADIUS_STEP = 1.1;

/** The test id of the scroller, which finds it after a draw. */
const SCROLLER_TEST_ID = "draw-toolbar-scroll";

/** Why one button of the actions row does nothing: its state, the id its description points to and the hidden line. */
interface ActionReason {
  readonly disabled: boolean;
  readonly id: string | undefined;
  readonly text: unknown;
}

/** Gives each toolbar its own id for the reason its point buttons do nothing. */
let reasonCount = 0;

/** What the Shapes button is called in the focus registry. */
const SHAPES_FOCUS_TARGET = "draw-shapes";

/**
 * The draw toolbar, drawn as a private element: a `section` landmark that holds
 * a `toolbar` with a switch for the kind of shape, the name and measures of the
 * shape under way or selected, why an edit left it invalid, buttons to add a
 * point at the map center, undo, redo, cancel or delete, open the list of shapes
 * and finish, a group of controls for the selected shape, and the hint. The
 * switch is a private element of this copy of the package, made once by its
 * name and drawn by this element's template. It draws a microtask after this
 * element's own nodes, so `flush()` alone does not give a parent its buttons.
 *
 * It holds no copy and does no drawing of shapes: its parent hands it the words
 * (`drawToolbarContent`) and what to show, and is told by the callback
 * properties what a person did. It never changes the kind itself. The primary
 * button is Finish while a shape is being drawn and Done otherwise, in one
 * element, so focus stays put when it changes; Cancel and Delete are one button
 * for the same reason. Once drawn it moves focus to the chosen shape type,
 * because the person has just chosen Draw, unless focus has moved since the
 * element joined the page.
 *
 * Escape and the undo keys work from anywhere in the toolbar; the arrow, delete
 * and bracket keys work only inside the selected shape's group, because the
 * shape switch beside it uses the arrows itself. `keyCommand` says whether a key
 * was a draw command, and only then is the key stopped. The scroller keeps
 * `data-scroll-more` current, so its style fades the end that has more.
 */
export class DrawToolbarElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    mode: { attribute: false },
    status: { attribute: false },
    measure: { attribute: false },
    issue: { attribute: false },
    drawing: { attribute: false },
    selected: { attribute: false },
    vertexSelected: { attribute: false },
    canRemovePoint: { attribute: false },
    canUndo: { attribute: false },
    canRedo: { attribute: false },
    groupKind: { attribute: false },
    groupLabel: { attribute: false },
    groupCaption: { attribute: false },
    direction: { attribute: false },
  };

  /** Every word of the toolbar. */
  declare content: DrawToolbarContent;
  /** The kind of shape the next tap starts. */
  declare mode: DrawKind;
  /** The name of the shape being drawn or selected, or how many there are. */
  declare status: string;
  /** The measures of that shape, or an empty string. */
  declare measure: string;
  /** What to do about an invalid shape, or an empty string. */
  declare issue: string;
  /** Whether a shape is being drawn, which makes the primary button Finish and the remove button Cancel. */
  declare drawing: boolean;
  /** Whether a shape is selected, which enables Delete and chooses the selected shape's hint. */
  declare selected: boolean;
  /** Whether a point of the selected shape is selected. */
  declare vertexSelected: boolean;
  /** Whether the selected shape can lose a point and keep to its minimum. */
  declare canRemovePoint: boolean;
  /** Whether there is a change to revert. */
  declare canUndo: boolean;
  /** Whether there is an undone change to reapply. */
  declare canRedo: boolean;
  /** Which group of controls the selected shape has. */
  declare groupKind: DrawGroupKind;
  /** The name of that group, which only assistive technology reads. */
  declare groupLabel: string;
  /** Which point is selected, shown above the path buttons, or an empty string. */
  declare groupCaption: string;
  /** The page's reading direction, which the switch's arrow keys follow. */
  declare direction: "ltr" | "rtl";

  /** Called with the kind a person picked. */
  setMode: ((kind: DrawKind) => void) | undefined = undefined;
  /** Called by the button that adds a point at the map center, or moves the selected one there. */
  addPoint: (() => void) | undefined = undefined;
  /** Called by undo, unless there is nothing to undo. */
  undo: (() => void) | undefined = undefined;
  /** Called by redo, unless there is nothing to redo. */
  redo: (() => void) | undefined = undefined;
  /** Called by the remove button while a shape is being drawn. */
  cancel: (() => void) | undefined = undefined;
  /** Called by the remove button when no shape is being drawn, unless none is selected. */
  deleteSelected: (() => void) | undefined = undefined;
  /** Called by the button that opens the list of shapes. */
  openShapes: (() => void) | undefined = undefined;
  /** Called by the primary button while a shape is being drawn. */
  finish: (() => void) | undefined = undefined;
  /** Called by the primary button when no shape is being drawn. */
  done: (() => void) | undefined = undefined;
  /** Called by Previous point (`-1`) and Next point (`1`). */
  stepVertex: ((delta: 1 | -1) => void) | undefined = undefined;
  /** Called by the button that adds a point after the selected one, unless none is selected. */
  insertPoint: (() => void) | undefined = undefined;
  /** Called by the button that removes the selected point, unless none is selected. */
  removePoint: (() => void) | undefined = undefined;
  /** Called with the factor a circle's radius is multiplied by. */
  scaleRadius: ((factor: number) => void) | undefined = undefined;
  /** Called by the button that sets a circle's radius to the map center. */
  radiusToCenter: (() => void) | undefined = undefined;
  /** Runs a key as a draw command, and says whether it was one. */
  keyCommand: ((event: DrawKeyEvent) => boolean) | undefined = undefined;

  readonly #reasonId = `draw-point-reason-${++reasonCount}`;
  readonly #modes = this.#modeSwitch();
  /** Whether the selected shape's controls had the focus when they went. */
  readonly #groupFocus = new FocusClaim();
  /** What had focus as this element joined the page, before any parent effect or later action moved it. */
  #focusedOnConnection: Element | null = null;
  /** The scroller whose edges are being watched, once it has drawn. */
  #watched: HTMLElement | null = null;
  #stopWatching: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.content = {
      landmarkName: "",
      label: "",
      shapeToDraw: "",
      modes: [],
      addPoint: "",
      movePoint: "",
      addPointLabel: "",
      movePointLabel: "",
      shapesLabel: "",
      undo: "",
      nothingToUndo: "",
      redo: "",
      nothingToRedo: "",
      cancelShape: "",
      deleteShape: "",
      selectShapeFirst: "",
      shapesAndExport: "",
      finish: "",
      done: "",
      previousPoint: "",
      nextPoint: "",
      insertPoint: "",
      insertPointLabel: "",
      selectPointFirst: "",
      atFewestPoints: "",
      removePoint: "",
      removePointLabel: "",
      smallerRadius: "",
      smallerRadiusLabel: "",
      largerRadius: "",
      largerRadiusLabel: "",
      radiusToCenter: "",
      radiusToCenterLabel: "",
      hints: { point: "", line: "", polygon: "", circle: "" },
      selectedHint: "",
    };
    this.mode = "polygon";
    this.status = "";
    this.measure = "";
    this.issue = "";
    this.drawing = false;
    this.selected = false;
    this.vertexSelected = false;
    this.canRemovePoint = false;
    this.canUndo = false;
    this.canRedo = false;
    this.groupKind = "none";
    this.groupLabel = "";
    this.groupCaption = "";
    this.direction = "ltr";
  }

  /**
   * The button that opens the list of shapes, once the toolbar has drawn it,
   * else null. The same node on every draw, so a parent that registers it as
   * the control focus returns to needs to do so once.
   */
  get shapesButton(): HTMLElement | null {
    return this.querySelector<HTMLElement>(
      `[data-focus-target="${SHAPES_FOCUS_TARGET}"]`,
    );
  }

  override connectedCallback(): void {
    this.#focusedOnConnection = document.activeElement;
    super.connectedCallback();
    if (this.hasUpdated) {
      // The scroller is still drawn, but nothing watches it now.
      this.requestUpdate();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopWatching?.();
    this.#stopWatching = undefined;
    this.#watched = null;
  }

  protected override willUpdate(): void {
    const control = this.#modes;
    control.label = this.content.shapeToDraw;
    control.options = this.content.modes;
    control.value = this.mode;
    control.direction = this.direction;
  }

  protected override firstUpdated(): void {
    void this.#focusChosenShape();
  }

  protected override update(changed: PropertyValues): void {
    this.#groupFocus.during(() => super.update(changed));
  }

  protected override updated(): void {
    if (this.#groupFocus.settle(false)) {
      this.#focusFirst();
    }
    if (this.querySelector("fieldset")?.contains(document.activeElement)) {
      this.#groupFocus.gained();
    }
    const scroller = this.querySelector<HTMLElement>(
      `[data-testid="${SCROLLER_TEST_ID}"]`,
    );
    if (scroller === null) {
      return;
    }
    if (scroller !== this.#watched) {
      this.#stopWatching?.();
      this.#watched = scroller;
      this.#stopWatching = watchScrollEdges(scroller);
    }
    refreshScrollEdges(scroller);
  }

  protected override render(): unknown {
    const { content } = this;
    return html`<section
      aria-label=${content.landmarkName}
      class=${styles.root}
      data-chrome="draw-toolbar"
    >
      <div
        role="toolbar"
        aria-label=${content.label}
        class=${`${surface({ variant: "floating", radius: "control" })} ${styles.toolbar}`}
        data-testid="draw-toolbar"
        @keydown=${this.#onKeyDown}
      >
        <div class=${styles.scroller} data-testid=${SCROLLER_TEST_ID}>
          <div class=${styles.header}>
            <p class=${styles.readout}><span class=${styles.status}><span data-testid="draw-status">${this.status}</span>${this.measure ? html`<span class=${styles.joiner}>, </span>` : nothing}</span>${this.measure ? html`<span class=${styles.measure} data-testid="draw-measure">${this.measure}</span>` : nothing}</p>
            ${this.#shapesButton()}
          </div>
          ${this.issue ? html`<p class=${styles.issue} data-testid="draw-issue">${drawIcon(WARNING_ICON, iconClass)}<span>${this.issue}</span></p>` : nothing}
          <div class=${styles.modesRow}>${this.#modes}</div>
          <div class=${styles.actions}>${this.#actions()}</div>
          ${this.#selectedGroup()}
          ${this.groupKind === "none" ? html`<p class=${styles.hint}>${this.selected && !this.drawing ? content.selectedHint : content.hints[this.mode]}</p>` : nothing}
        </div>
        <span class=${styles.moreCueBelow} data-testid="draw-toolbar-more" aria-hidden="true"></span>
        <div class=${styles.footer} data-testid="draw-toolbar-footer">${this.#primaryButton()}</div>
      </div>
    </section>`;
  }

  #actions(): unknown {
    const { content, drawing } = this;
    const undoReason = this.#actionReason(
      "undo",
      !this.canUndo,
      content.nothingToUndo,
    );
    const redoReason = this.#actionReason(
      "redo",
      !this.canRedo,
      content.nothingToRedo,
    );
    const removeReason = this.#actionReason(
      "remove",
      !drawing && !this.selected,
      content.selectShapeFirst,
    );
    return html`${buttonTemplate({
      variant: "secondary",
      label: this.vertexSelected
        ? content.movePointLabel
        : content.addPointLabel,
      ariaLabel: this.vertexSelected ? content.movePoint : content.addPoint,
      icon: CROSSHAIR_ICON,
      testId: "draw-add-point",
      onClick: () => this.addPoint?.(),
    })}${buttonTemplate({
      variant: "secondary",
      label: content.undo,
      icon: ARROW_U_UP_LEFT_ICON,
      mirrorInRtl: true,
      disabled: undoReason.disabled,
      describedBy: undoReason.id,
      testId: "draw-undo",
      onClick: () => this.undo?.(),
    })}${iconButtonTemplate({
      label: content.redo,
      icon: ARROW_U_UP_RIGHT_ICON,
      size: "control",
      className: styles.iconTarget,
      mirrorInRtl: true,
      disabled: redoReason.disabled,
      describedBy: redoReason.id,
      testId: "draw-redo",
      onClick: () => this.redo?.(),
    })}${iconButtonTemplate({
      label: drawing ? content.cancelShape : content.deleteShape,
      icon: drawing ? X_ICON : TRASH_ICON,
      size: "control",
      className: styles.iconTarget,
      disabled: removeReason.disabled,
      describedBy: removeReason.id,
      testId: "draw-remove",
      onClick: () => (drawing ? this.cancel?.() : this.deleteSelected?.()),
    })}${undoReason.text}${redoReason.text}${removeReason.text}`;
  }

  /**
   * Why a button of the row does nothing, as a hidden line its description
   * points to. Drawn only while the button is disabled, so a button that can
   * act has no description.
   */
  #actionReason(name: string, disabled: boolean, reason: string): ActionReason {
    if (!disabled) {
      return { disabled, id: undefined, text: nothing };
    }
    const id = `${this.#reasonId}-${name}`;
    return {
      disabled,
      id,
      text: html`<span class=${visuallyHidden} id=${id}>${reason}</span>`,
    };
  }

  /** The button that opens the list of shapes, at the end of the readout's row. */
  #shapesButton(): unknown {
    const { content } = this;
    return buttonTemplate({
      variant: "secondary",
      label: content.shapesLabel,
      ariaLabel: content.shapesAndExport,
      icon: SHAPES_ICON,
      focusTarget: SHAPES_FOCUS_TARGET,
      testId: "draw-shapes",
      onClick: () => this.openShapes?.(),
    });
  }

  /**
   * The primary button. Its other state's label is laid out as an invisible,
   * zero-height line beneath the visible one, so the button is as wide as the
   * longer of the two in both states, whatever the language.
   */
  #primaryButton(): unknown {
    const { content, drawing } = this;
    const [shown, other] = drawing
      ? [content.finish, content.done]
      : [content.done, content.finish];
    return buttonTemplate({
      variant: "primary",
      icon: CHECK_ICON,
      label: html`<span class=${styles.primaryLabel} data-reserve=${other}>${shown}</span>`,
      testId: "draw-done",
      onClick: () => (drawing ? this.finish?.() : this.done?.()),
    });
  }

  /**
   * The controls for the selected shape: step between its points, move one to
   * the map center, add or remove one, or change a circle's radius. Each is a
   * single tap, and the arrow keys move the selected point.
   */
  #selectedGroup(): unknown {
    if (this.groupKind === "none") {
      return nothing;
    }
    return html`<fieldset
      class=${styles.group}
      data-testid="draw-selected-group"
      data-draw-group=""
      @focusin=${() => this.#groupFocus.gained()}
      @focusout=${() => this.#groupFocus.lost()}
    >
      <legend class=${visuallyHidden} data-testid="draw-selected-label">${this.groupLabel}</legend>
      ${this.groupKind === "path" ? this.#pathGroup() : html`<div class=${styles.actions}>${this.#circleButtons()}</div>`}
    </fieldset>`;
  }

  /**
   * The path's buttons, under one line that says which point is selected or
   * why Add after and Remove do nothing yet: the two never show together, so
   * one line is enough.
   */
  #pathGroup(): unknown {
    return html`${this.#pathCaption()}<div class=${styles.actions}>${this.#pathButtons()}</div>`;
  }

  /** The line above the path's buttons: the reason they do nothing, which they point to, else the selected point, drawn for the eye only because the group's name already says it to a screen reader. */
  #pathCaption(): unknown {
    const reason = this.#pointReason();
    if (reason !== "") {
      return html`<p class=${styles.caption} id=${this.#reasonId} data-testid="draw-point-reason">${reason}</p>`;
    }
    return this.groupCaption === ""
      ? nothing
      : html`<p class=${styles.caption} aria-hidden="true" data-testid="draw-point-caption">${this.groupCaption}</p>`;
  }

  #pathButtons(): unknown {
    const { content } = this;
    return html`${iconButtonTemplate({
      label: content.previousPoint,
      icon: CARET_LEFT_ICON,
      size: "control",
      className: styles.iconTarget,
      mirrorInRtl: true,
      testId: "draw-vertex-prev",
      onClick: () => this.stepVertex?.(-1),
    })}${iconButtonTemplate({
      label: content.nextPoint,
      icon: CARET_RIGHT_ICON,
      size: "control",
      className: styles.iconTarget,
      mirrorInRtl: true,
      testId: "draw-vertex-next",
      onClick: () => this.stepVertex?.(1),
    })}${this.#pointEditButtons()}`;
  }

  /** Why Add after or Remove does nothing now, or an empty string when both can act. */
  #pointReason(): string {
    const { content } = this;
    if (!this.vertexSelected) {
      return content.selectPointFirst;
    }
    return this.canRemovePoint ? "" : content.atFewestPoints;
  }

  /**
   * Add after and remove, which are about the selected point. They are always
   * there and stay focusable, and do nothing, with the reason beside them,
   * while no point is selected or the shape is at its fewest points.
   */
  #pointEditButtons(): unknown {
    const { content } = this;
    const reason = this.#pointReason();
    const described = reason === "" ? undefined : this.#reasonId;
    return html`${buttonTemplate({
      variant: "secondary",
      label: content.insertPointLabel,
      ariaLabel: content.insertPoint,
      disabled: !this.vertexSelected,
      describedBy: this.vertexSelected ? undefined : described,
      testId: "draw-vertex-insert",
      onClick: () => this.insertPoint?.(),
    })}${buttonTemplate({
      variant: "secondary",
      label: content.removePointLabel,
      ariaLabel: content.removePoint,
      disabled: !this.vertexSelected || !this.canRemovePoint,
      describedBy: described,
      testId: "draw-vertex-remove",
      onClick: () => this.removePoint?.(),
    })}`;
  }

  /** Words and no icons: a minus beside "Smaller" and a plus beside "Larger" would only repeat them. */
  #circleButtons(): unknown {
    const { content } = this;
    return html`${buttonTemplate({
      variant: "secondary",
      label: content.smallerRadiusLabel,
      ariaLabel: content.smallerRadius,
      testId: "draw-radius-smaller",
      onClick: () => this.scaleRadius?.(1 / RADIUS_STEP),
    })}${buttonTemplate({
      variant: "secondary",
      label: content.largerRadiusLabel,
      ariaLabel: content.largerRadius,
      testId: "draw-radius-larger",
      onClick: () => this.scaleRadius?.(RADIUS_STEP),
    })}${buttonTemplate({
      variant: "secondary",
      label: content.radiusToCenterLabel,
      ariaLabel: content.radiusToCenter,
      icon: CROSSHAIR_ICON,
      testId: "draw-radius-center",
      onClick: () => this.radiusToCenter?.(),
    })}`;
  }

  /** The shape switch of this copy of the package, reporting through `choose`. */
  #modeSwitch(): SegmentedControlElement {
    const control = document.createElement(
      defineSegmentedControl(),
    ) as SegmentedControlElement;
    control.className = `${segmentedGroup} ${styles.modes}`;
    control.setAttribute("data-testid", "draw-mode");
    control.itemTestId = "draw-mode";
    control.choose = (value) => this.setMode?.(value as DrawKind);
    return control;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) {
      return;
    }
    const inGroup =
      event.target instanceof Element &&
      event.target.closest("[data-draw-group]") !== null;
    const handled =
      event.key === "Escape" ||
      event.ctrlKey ||
      event.metaKey ||
      (inGroup && GROUP_KEYS.has(event.key));
    if (handled && this.keyCommand?.(event)) {
      event.preventDefault();
    }
  };

  /**
   * Focus goes to the chosen shape type, or the first button where there is
   * none, once the switch has drawn its own, unless something has taken focus
   * since the element joined the page: a parent that returns focus to the
   * Shapes button as the sheet closes does so as it commits, and a person may
   * have moved on while the elements loaded. Neither is overruled.
   */
  async #focusChosenShape(): Promise<void> {
    await this.#modes.updateComplete;
    if (document.activeElement !== this.#focusedOnConnection) {
      return;
    }
    this.#focusFirst();
  }

  /** Focuses the chosen shape type, or the first button where there is none. */
  #focusFirst(): void {
    const chosen = this.querySelector<HTMLElement>(
      '[role="radio"][data-state="on"]',
    );
    (chosen ?? this.querySelector("button"))?.focus();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineDrawToolbar(): string {
  tag ??= defineUnderFreeName("draw", DrawToolbarElement);
  return tag;
}
