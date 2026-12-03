// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import type { DataLayersSession } from "../layers/dataLayersSession";
import {
  createMapDataLayersBinding,
  type MapDataLayersOptions,
} from "../layers/mapDataLayersBinding";
import {
  bindDrawToAdapter,
  type DrawBindingInputs,
} from "../tools/DrawToolbar/drawMapBinding";

/** What {@link createMapBindings} connects the map's engine to. */
export interface MapBindingsInputs {
  /**
   * The layers session and what its binding reads, or null for a map with no
   * data layers. Whether there is a session is settled when the bindings are
   * made; only its options change after.
   */
  readonly layers: {
    readonly session: DataLayersSession;
    readonly options: MapDataLayersOptions;
  } | null;
  /** The draw tool's handles and the callbacks that receive a press or hover on one. */
  readonly draw: DrawBindingInputs;
}

/** The map's engine's connections to the interface's sessions, as one object. */
export interface MapBindings {
  /**
   * Takes in new inputs: new layer options, new handles, and new callbacks for
   * the handles. Does nothing once stopped. It cannot change the layers
   * session or whether there is one: the owner makes new bindings for a
   * different session, or when `layers` goes from null to a session or back.
   */
  readonly update: (inputs: MapBindingsInputs) => void;
  /** Disconnects everything: the layers come off the map and the handles are taken away. Safe to call twice. */
  readonly stop: () => void;
}

/**
 * Connects the layers session and the draw tool to a live map's engine, with
 * no React or DOM: the data layers drawn through the adapter and the handles
 * of the selected shape, the work of `createMapDataLayersBinding` and
 * `bindDrawToAdapter`. The owner of the map calls it when the engine exists,
 * and `stop` when the engine goes.
 *
 * @remarks The callbacks for a handle are read through the latest inputs, so
 *   a new function does not disconnect the tool and clear its handles.
 */
export function createMapBindings(
  adapter: MapAdapter,
  initial: MapBindingsInputs,
): MapBindings {
  let latest = initial;
  let stopped = false;
  const layers = initial.layers
    ? createMapDataLayersBinding(
        adapter,
        initial.layers.session,
        initial.layers.options,
      )
    : null;
  const draw = bindDrawToAdapter(adapter, {
    handles: initial.draw.handles,
    onHandleDrag: (drag) => latest.draw.onHandleDrag(drag),
    onHandleHover: (id) => latest.draw.onHandleHover(id),
  });
  return {
    update(inputs) {
      if (stopped) {
        return;
      }
      latest = inputs;
      if (inputs.layers) {
        layers?.update(inputs.layers.options);
      }
      draw.setHandles(inputs.draw.handles);
    },
    stop() {
      stopped = true;
      layers?.stop();
      draw.dispose();
    },
  };
}
