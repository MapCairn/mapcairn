// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import * as styles from "./Layers.css";
import type { TurnedOff } from "./layerTypes";

/** A Turn off button: the words, and how it is laid out. */
export interface TurnOffButton {
  readonly variant: "secondary" | "quiet";
  readonly label: string;
  /** The accessible name, which begins with the visible label, when the name says more than the label does. */
  readonly ariaLabel?: string;
  /** What follows the label in lighter type, such as "3 on", or null. */
  readonly detail: string | null;
  /** A class added to the button's own, or null. */
  readonly className: string | null;
  /** Whether the action does nothing, with `aria-disabled`; the button stays. */
  readonly disabled: boolean;
  /** Why the action does nothing, read with the button through `aria-describedby`, when it is disabled. */
  readonly reason?: string;
}

/** What a Turn off action says once it has run, and how Undo is named. */
export interface UndoOffer {
  /** The plain status: "Turned off 3 layers." */
  readonly text: string;
  /** Undo's accessible name, which begins with its visible word. */
  readonly label: string;
  /** Undo's visible word. */
  readonly word: string;
}

/** What one action row draws: its button and, once it has run, its status and Undo. */
export interface TurnOffRowView {
  /** The row's class, which says how it sits in the section. */
  readonly rowClass: string;
  /** The action's button, or null when it has none to show. */
  readonly button: TurnOffButton | null;
  /** What to say, with Undo, or null when this action has not just run. */
  readonly undo: UndoOffer | null;
}

/** What {@link turnOffAllView} reads. */
export interface TurnOffAllInput {
  readonly messages: MessageCatalogue;
  /** The batch Undo would turn back on, or null. */
  readonly turnedOff: TurnedOff | null;
  /** How many layers are on. */
  readonly count: number;
}

/** What {@link turnOffGroupView} reads. */
export interface TurnOffGroupInput extends TurnOffAllInput {
  /** Whether the offer on show belongs to this group. */
  readonly holdsUndo: boolean;
  /** The group's heading as the person reads it. */
  readonly heading: string;
}

/**
 * "Turn off all layers", with how many are on. It is disabled, not hidden,
 * when none is, and it stays once it has run: the status and Undo follow it,
 * for a batch that covered every layer.
 */
export function turnOffAllView({
  messages,
  turnedOff,
  count,
}: TurnOffAllInput): TurnOffRowView {
  const undo =
    turnedOff?.group === null
      ? {
          text: messages.plural("layers.turnOff.doneAll", {
            count: turnedOff.count,
          }),
          label: messages.plural("layers.turnOff.undoAll", {
            count: turnedOff.count,
          }),
          word: messages.t("layers.turnOff.undo", {}),
        }
      : null;
  return {
    rowClass: styles.turnOffRow,
    button: {
      variant: "secondary",
      label: messages.t("layers.turnOff.all", {}),
      detail: messages.plural("layers.turnOff.count", { count }),
      className: null,
      disabled: count === 0,
      ...(count === 0 ? { reason: messages.t("layers.turnOff.none", {}) } : {}),
    },
    undo,
  };
}

/**
 * "Turn off N", named "Turn off N in <group>", shown while the group has layers on. Once it has
 * run, its status and Undo take the row under the group's heading. Null when
 * there is nothing to show: no layer of the group is on and it holds no Undo.
 */
export function turnOffGroupView({
  messages,
  turnedOff,
  holdsUndo,
  heading,
  count,
}: TurnOffGroupInput): TurnOffRowView | null {
  const undo =
    turnedOff && holdsUndo
      ? {
          text: messages.plural("layers.turnOff.doneGroup", {
            count: turnedOff.count,
            group: heading,
          }),
          label: messages.plural("layers.turnOff.undoGroup", {
            count: turnedOff.count,
            group: heading,
          }),
          word: messages.t("layers.turnOff.undo", {}),
        }
      : null;
  if (undo === null && count === 0) {
    return null;
  }
  return {
    rowClass: styles.groupActions,
    button:
      count > 0
        ? {
            variant: "quiet",
            label: messages.plural("layers.turnOff.groupShort", { count }),
            ariaLabel: messages.plural("layers.turnOff.group", {
              count,
              group: heading,
            }),
            detail: null,
            className: styles.groupTurnOff,
            disabled: false,
          }
        : null,
    undo,
  };
}
