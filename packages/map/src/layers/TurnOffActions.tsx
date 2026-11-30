// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useMemo } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import { useMessages } from "../services";
import type { TurnOffRowElement } from "./TurnOffRowElement";
import {
  type TurnOffRowView,
  turnOffAllView,
  turnOffGroupView,
} from "./turnOffView";
import type { DataLayers } from "./useDataLayers";

/** Props for {@link TurnOffAll}. */
export interface TurnOffAllProps {
  readonly layers: DataLayers;
  /** The layers it would turn off: every layer that is on. */
  readonly ids: readonly string[];
}

/** Props for {@link TurnOffGroup}. */
export interface TurnOffGroupProps {
  readonly layers: DataLayers;
  /** The group's key, which does not change with the language: passed to `turnOff` to say which action asked. */
  readonly group: string;
  /** Whether the Undo on offer belongs to this group, which the section works out from the layers it would turn back on. */
  readonly holdsUndo: boolean;
  /** The group's heading as the person reads it, for the button and the status. */
  readonly heading: string;
  /** The layers it would turn off: those of the group that are on. */
  readonly ids: readonly string[];
}

interface TurnOffRowProps {
  readonly layers: DataLayers;
  readonly view: TurnOffRowView;
  /** What a press of the action's button does. */
  readonly press: () => void;
}

/**
 * One action's row, drawn by a private element (`TurnOffRowElement`). This
 * part hands it the view and what to do with a press, Undo and the countdown's
 * holds. The view is rebuilt only when what it reads changes, so a commit that
 * changes none of it draws nothing.
 */
function TurnOffRow({ layers, view, press }: TurnOffRowProps) {
  const elements = useLoadedPrivateElements();
  const { undoTurnOff, holdUndo, releaseUndo } = layers;
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<TurnOffRowElement>
      tag={elements.value.turnOffRow}
      className={elementHost}
      configure={(row) => {
        row.view = view;
        row.press = press;
        row.undo = undoTurnOff;
        row.hold = holdUndo;
        row.release = releaseUndo;
      }}
    />
  );
}

/**
 * "Turn off all layers", with how many are on. It is disabled, not hidden,
 * when none is, and it stays once it has run: the status and Undo follow it.
 * The status is plain text; the hook announces the action once, through the
 * shared live region.
 */
export function TurnOffAll({ layers, ids }: TurnOffAllProps) {
  const messages = useMessages();
  const { turnedOff, turnOff } = layers;
  const count = ids.length;
  const view = useMemo(
    () => turnOffAllView({ messages, turnedOff, count }),
    [messages, turnedOff, count],
  );
  return <TurnOffRow layers={layers} view={view} press={() => turnOff(ids)} />;
}

/**
 * "Turn off N in <group>", shown while the group has layers on. Once it has
 * run, its status and Undo take the row under the group's heading.
 */
export function TurnOffGroup({
  layers,
  group,
  heading,
  ids,
  holdsUndo,
}: TurnOffGroupProps) {
  const messages = useMessages();
  const { turnedOff, turnOff } = layers;
  const count = ids.length;
  const view = useMemo(
    () => turnOffGroupView({ messages, turnedOff, holdsUndo, heading, count }),
    [messages, turnedOff, holdsUndo, heading, count],
  );
  if (view === null) {
    return null;
  }
  return (
    <TurnOffRow
      layers={layers}
      view={view}
      press={() => turnOff(ids, { group })}
    />
  );
}
