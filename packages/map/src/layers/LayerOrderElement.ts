// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { repeat } from "lit/directives/repeat.js";
import { FocusClaim } from "../lit/focusClaim";
import { CARET_DOWN_ICON, CARET_UP_ICON } from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import type { HeadingLevel } from "../panels/Section/headingLevel";
import { subheadingTemplate } from "../panels/Section/sectionTemplate";
import { iconButtonTemplate } from "../ui/IconButton/iconButtonTemplate";
import * as styles from "./Layers.css";
import type { LayerOrderView, OrderRow } from "./layerOrderView";
import type { MoveDirection } from "./layerStack";

/**
 * The Order on the map list of the Layers section, drawn as a private
 * element: a heading and one row for each layer that is on, top of the map
 * first, each with Move up and Move down buttons. There is no drag, so every
 * move is a press of a button. A button at the end a move would pass is
 * `aria-disabled` and stays focusable, and a press does nothing.
 *
 * It holds no copy and keeps no order: its parent hands it the words and rows
 * (`layerOrderView`) and is told by `move` what a person pressed. Each row is
 * keyed by its layer's id, so a row that moves keeps its nodes, and the press
 * keeps focus: a browser blurs a node that is moved, so when focus was inside
 * the list and is left with nothing after a draw, it goes back to the button
 * that had it. A person who moved on, or a button whose layer left the list,
 * is left alone.
 */
export class LayerOrderElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
    level: { attribute: false },
  };

  /** The words and rows, or null when there is no order to show. */
  declare view: LayerOrderView | null;
  /** The level of the heading, which follows the section's group headings. */
  declare level: HeadingLevel;
  /** Called by a row's Move up and Move down with the layer's id. */
  move: ((id: string, direction: MoveDirection) => void) | undefined =
    undefined;

  readonly #claim = new FocusClaim();
  #lastFocused: HTMLElement | null = null;

  constructor() {
    super();
    this.view = null;
    this.level = 3;
  }

  /** The draw is what tells a browser's blur of a moved node from a person moving on. */
  protected override update(changed: PropertyValues): void {
    this.#claim.during(() => super.update(changed));
  }

  protected override updated(): void {
    const handBack = this.#claim.settle(false);
    const target = this.#lastFocused;
    if (handBack && target?.isConnected) {
      target.focus({ preventScroll: true });
    }
    if (this.contains(document.activeElement)) {
      this.#claim.gained();
    }
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<div
      class=${styles.group}
      @focusin=${(event: FocusEvent) => this.#gained(event)}
      @focusout=${() => this.#claim.lost()}
    >${subheadingTemplate(this.level, view.title)}<ol class=${styles.orderList} data-testid="layer-order">${repeat(
      view.rows,
      ({ id }) => id,
      (row) => this.#row(row),
    )}</ol></div>`;
  }

  #gained(event: FocusEvent): void {
    this.#lastFocused = event.target as HTMLElement;
    this.#claim.gained();
  }

  #row({ id, name, up, down }: OrderRow): TemplateResult {
    const button = (
      way: MoveDirection,
      { label, disabled }: OrderRow["up"],
    ): TemplateResult =>
      iconButtonTemplate({
        label,
        icon: way === "up" ? CARET_UP_ICON : CARET_DOWN_ICON,
        size: "compact",
        disabled,
        testId: `layer-order-${way}`,
        onClick: () => this.move?.(id, way),
      });
    return html`<li class=${styles.orderRow} data-testid=${`layer-order-${id}`}><bdi class=${styles.orderName}>${name}</bdi><span class=${styles.orderActions}>${button("up", up)}${button("down", down)}</span></li>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineLayerOrder(): string {
  tag ??= defineUnderFreeName("layer-order", LayerOrderElement);
  return tag;
}
