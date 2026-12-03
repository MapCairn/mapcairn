// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { bindDrawToAdapter, type DrawMapBinding } from "./drawMapBinding";
import type { UseDraw } from "./useDraw";

/** Props for {@link DrawMapBindings}. */
export interface DrawMapBindingsProps {
  /** The map's engine once it exists, or null while there is none. */
  readonly adapter: MapAdapter | null;
  /** The drawing state from `useDrawOf`. */
  readonly draw: UseDraw;
}

/**
 * Connects the draw tool to the live map without drawing anything: it gives
 * the adapter the handles of the selected shape, and passes the adapter's
 * handle presses and hovers to the tool. Render it inside `MapView`.
 *
 * @remarks The handles are cleared when the tool closes or the map goes, so a
 *   press on the bare map never starts a drag that nothing draws.
 */
export function DrawMapBindings({ adapter, draw }: DrawMapBindingsProps) {
  const { handles, onHandleDrag, onHandleHover } = draw;
  const handlesRef = useLatestRef(handles);
  const bindingRef = useRef<DrawMapBinding | null>(null);

  useEffect(() => {
    if (!adapter) {
      return;
    }
    const binding = bindDrawToAdapter(adapter, {
      handles: handlesRef.current,
      onHandleDrag,
      onHandleHover,
    });
    bindingRef.current = binding;
    return () => {
      bindingRef.current = null;
      binding.dispose();
    };
  }, [adapter, handlesRef, onHandleDrag, onHandleHover]);

  useEffect(() => {
    bindingRef.current?.setHandles(handles);
  }, [handles]);

  return null;
}
