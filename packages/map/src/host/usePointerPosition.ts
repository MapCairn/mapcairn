// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MapAdapter } from "@mapcairn/core";
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useMemo,
} from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { createPointerPosition } from "./pointerPosition";

/** Options for {@link usePointerPosition}. */
export interface UsePointerPositionOptions {
  /** The map region; positions are measured from its top-left corner. */
  readonly hostRef: RefObject<HTMLElement | null>;
  /** Returns the mounted adapter, or null while there is none. */
  readonly getAdapter: () => MapAdapter | null;
  /** Receives the position under a mouse or pen, or null when it leaves the map. */
  readonly onPointerMove?: (latlng: LatLng | null) => void;
}

/** The handlers to spread on the map region. */
export interface UsePointerPosition {
  readonly onPointerMove: (event: ReactPointerEvent) => void;
  readonly onPointerLeave: (event: ReactPointerEvent) => void;
}

/**
 * {@link createPointerPosition} for a React map region: the latest options are
 * read when it needs them and a pending frame is dropped on unmount. Deletable
 * once the map region's owner is not React.
 */
export function usePointerPosition(
  options: UsePointerPositionOptions,
): UsePointerPosition {
  const optionsRef = useLatestRef(options);
  const position = useMemo(
    () =>
      createPointerPosition(() => {
        const { hostRef, getAdapter, onPointerMove } = optionsRef.current;
        return { host: hostRef.current, getAdapter, onPointerMove };
      }),
    [optionsRef],
  );
  useEffect(() => position.dispose, [position]);
  return useMemo(
    () => ({
      onPointerMove: position.onPointerMove,
      // The browser's own target: React's leave event names the nearest
      // element React drew, which is above what a private element draws.
      onPointerLeave: (event) =>
        position.onPointerLeave({
          pointerType: event.pointerType,
          relatedTarget: event.nativeEvent.relatedTarget,
        }),
    }),
    [position],
  );
}
