// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useMemo,
} from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { createLongPress, type MapLongPressEvent } from "./longPress";

/** Options for {@link useLongPress}. */
export interface UseLongPressOptions {
  /** The map region element; points are measured from its top-left corner. */
  readonly hostRef: RefObject<HTMLElement | null>;
  /** Returns the mounted adapter, or null while there is none. */
  readonly getAdapter: () => MapAdapter | null;
  /** Called once per long-press. Without it, presses are ignored. */
  readonly onLongPress?: (event: MapLongPressEvent) => void;
}

/** The pointer handlers to spread on the host, plus hooks for the map engine. */
export interface UseLongPress {
  /** The pointer and context-menu handlers to spread on the map host element. */
  readonly handlers: {
    readonly onPointerDown: (event: ReactPointerEvent) => void;
    readonly onPointerMove: (event: ReactPointerEvent) => void;
    readonly onPointerUp: (event: ReactPointerEvent) => void;
    readonly onPointerCancel: (event: ReactPointerEvent) => void;
    readonly onContextMenu: (event: ReactMouseEvent) => void;
  };
  /** Cancels a pending press. Call it when the map moves. */
  readonly cancel: () => void;
  /**
   * Returns true, once, for the engine click that follows a long-press, so the
   * caller can drop it. A new press clears the flag, so a missing engine click
   * never swallows a later one.
   */
  readonly consumeClick: () => boolean;
}

/**
 * {@link createLongPress} for a React map region: the same press, with the
 * latest options read when it needs them and a pending press dropped on
 * unmount. Deletable once the map region's owner is not React.
 */
export function useLongPress(options: UseLongPressOptions): UseLongPress {
  const optionsRef = useLatestRef(options);
  const press = useMemo(
    () =>
      createLongPress(() => {
        const { hostRef, getAdapter, onLongPress } = optionsRef.current;
        return { host: hostRef.current, getAdapter, onLongPress };
      }),
    [optionsRef],
  );
  useEffect(() => press.cancel, [press]);
  return useMemo(() => {
    const { cancel, consumeClick, ...handlers } = press;
    return { handlers, cancel, consumeClick };
  }, [press]);
}
