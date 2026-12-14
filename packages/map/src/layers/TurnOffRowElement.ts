// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { FocusClaim } from "../lit/focusClaim";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { visuallyHidden } from "../ui/VisuallyHidden";
import * as styles from "./Layers.css";
import type { TurnOffButton, TurnOffRowView, UndoOffer } from "./turnOffView";

let reasonCount = 0;

/** An id for a row's reason that no other row has. */
function newReasonId(): string {
  reasonCount += 1;
  return `mapcairn-turn-off-${reasonCount}`;
}

/**
 * One Turn off action, drawn as a private element: its button and, once it has
 * run, its status and Undo after it. It serves "Turn off all layers" and a
 * group's "Turn off N in ..." alike, because `view` says everything that
 * differs. It holds no copy and reads no layers state: a press and Undo reach the
 * parent as callbacks.
 *
 * It keeps focus on the page. When the status appears or goes, focus follows
 * to the first button of the row only if it was inside the row and nothing
 * else has taken it since, so a person who moved on is left alone.
 */
export class TurnOffRowElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
  };

  /** What the row draws, or null when it has nothing to show. */
  declare view: TurnOffRowView | null;
  /** Called when a person presses the action's button, unless it is disabled. */
  press: (() => void) | undefined = undefined;
  /** Called when a person presses Undo. */
  undo: (() => void) | undefined = undefined;

  readonly #claim = new FocusClaim();
  #showedUndo = false;
  readonly #reasonId = newReasonId();

  constructor() {
    super();
    this.view = null;
  }

  /**
   * A browser blurs the focused button as the draw takes it off the page,
   * while it is still on it, so the draw is what tells that blur from a
   * person moving on.
   */
  protected override update(changed: PropertyValues): void {
    this.#claim.during(() => super.update(changed));
  }

  protected override updated(): void {
    const showsUndo = this.view?.undo != null;
    if (showsUndo === this.#showedUndo) {
      return;
    }
    this.#showedUndo = showsUndo;
    if (this.#claim.settle(false)) {
      this.querySelector("button")?.focus({ preventScroll: true });
    }
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<div
      class=${view.rowClass}
      @focusin=${() => this.#claim.gained()}
      @focusout=${() => this.#claim.lost()}
    >${view.button ? this.#button(view.button) : nothing}${view.undo ? this.#status(view.undo) : nothing}</div>`;
  }

  #button({
    variant,
    label,
    ariaLabel,
    detail,
    className,
    disabled,
    reason,
  }: TurnOffButton) {
    const reasonId = this.#reasonId;
    const button = buttonTemplate({
      variant,
      label:
        detail === null
          ? label
          : html`${label}<span class=${styles.turnOffCount}>${detail}</span>`,
      ariaLabel,
      className: className ?? undefined,
      disabled,
      describedBy: reason === undefined ? undefined : reasonId,
      onClick: () => this.press?.(),
    });
    return reason === undefined
      ? button
      : html`${button}<span id=${reasonId} class=${visuallyHidden}>${reason}</span>`;
  }

  #status({ text, label, word }: UndoOffer) {
    return html`<div class=${styles.undoStatus}>${text}${buttonTemplate({
      variant: "quiet",
      label: word,
      ariaLabel: label,
      onClick: () => this.undo?.(),
    })}</div>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineTurnOffRow(): string {
  tag ??= defineUnderFreeName("turn-off-row", TurnOffRowElement);
  return tag;
}
