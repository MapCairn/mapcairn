// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type FormatterRegistry,
  hasZoomWindow,
  isQueryLayer,
  type MapAdapter,
  type MapFeatureClick,
  type MessageCatalog,
} from "@mapcairn/core";
import type {
  DataLayersSession,
  DataLayersSnapshot,
} from "./dataLayersSession";
import { layerStates } from "./dataLayersView";
import {
  clearDrawn,
  type DrawnLayers,
  drawLayers,
  drawnLayerId,
} from "./layerDrawing";
import { inStackOrder } from "./layerStack";
import type { DataLayerState } from "./layerTypes";

/** How long the map must stay still, in milliseconds, before layers that depend on its view are told it. */
export const VIEW_SETTLE_MS = 400;

/** What the binding reads that can change while it is connected. */
export interface MapDataLayersOptions {
  /** The messages the figures in labels are written with. A new catalog draws the labels again. */
  readonly messages: MessageCatalog;
  /** The formatters label templates may name. */
  readonly formatters: FormatterRegistry;
  /** True while taps on the map mean something else, such as measuring. */
  readonly ignoreTaps: boolean;
  /** Called after a tap on a point has selected it, so the app can open its card. */
  readonly onFeatureClick?: (tap: MapFeatureClick) => void;
}

/** A live connection between a data layers session and one map adapter. */
export interface MapDataLayersBinding {
  /** Takes in new options: the layers are drawn again when the messages or formatters are not the ones they were drawn with. Does nothing once stopped. */
  readonly update: (options: MapDataLayersOptions) => void;
  /** Stops listening and takes everything it drew off the map. Safe to call twice. */
  readonly stop: () => void;
}

/**
 * Connects a data layers session to a live map: draws the layers that are on
 * through the adapter, and removes them as they go; hands the adapter's tile
 * reports and taps on features to the session; and tells layers that depend on
 * the view what it is, straight away when one is turned on and after the map
 * has been still for {@link VIEW_SETTLE_MS} otherwise. It has no DOM,
 * so the map's bindings (`createMapBindings`) and a Lit part can share it.
 *
 * @remarks It draws the session's snapshot as it is when it starts and after
 *   each change. Nothing here names a layer: what changed since the last pass
 *   is worked out by `drawLayers`.
 */
export function createMapDataLayersBinding(
  adapter: MapAdapter,
  session: DataLayersSession,
  initial: MapDataLayersOptions,
): MapDataLayersBinding {
  let options = initial;
  let stopped = false;
  let drawn: DrawnLayers = new Map();
  let stopViewWatch: (() => void) | null = null;
  let computed: {
    readonly definitions: DataLayersSnapshot["definitions"];
    readonly state: DataLayersSnapshot["state"];
    readonly language: string;
    readonly states: readonly DataLayerState[];
  } | null = null;

  /** The layers as the ui shows them, worked out again only when what they come from changed. */
  function statesOf(snapshot: DataLayersSnapshot): readonly DataLayerState[] {
    const { definitions, state } = snapshot;
    const { language } = options.messages;
    if (
      computed?.definitions === definitions &&
      computed.state === state &&
      computed.language === language
    ) {
      return computed.states;
    }
    const states = layerStates(definitions, state, new Intl.Collator(language));
    computed = { definitions, state, language, states };
    return states;
  }

  function refresh(): void {
    if (stopped) {
      return;
    }
    const snapshot = session.getSnapshot();
    const states = statesOf(snapshot);
    drawn = drawLayers(
      adapter,
      inStackOrder(states, snapshot.state.enabled),
      snapshot.state.detail,
      drawn,
      {
        now: session.now,
        formatters: options.formatters,
        catalog: options.messages,
        refreshes: snapshot.state.refreshes,
      },
    );
    // Query layers ask for what is in view, and layers with a zoom window say
    // which level to zoom to, so they are told once the map has settled (and
    // straight away when one is turned on), never while it moves.
    watchView(
      states.some(
        ({ enabled, definition }) =>
          enabled && (isQueryLayer(definition) || hasZoomWindow(definition)),
      ),
    );
  }

  function reportView(): void {
    session.setView(adapter.getBounds(), adapter.getView().zoom);
  }

  function watchView(needed: boolean): void {
    if (needed === (stopViewWatch !== null)) {
      return;
    }
    if (!needed) {
      stopViewWatch?.();
      stopViewWatch = null;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopMoves = adapter.on("moveEnd", () => {
      clearTimeout(timer);
      timer = setTimeout(reportView, VIEW_SETTLE_MS);
    });
    stopViewWatch = () => {
      clearTimeout(timer);
      stopMoves();
    };
    // The watch is in place first: reporting changes the session, which
    // refreshes this binding again.
    reportView();
  }

  const stops = [
    session.subscribe(refresh),
    adapter.on("tileLayerSlow", ({ layerId, tiles }) => {
      session.reportTilesSlow(drawnLayerId(layerId), tiles);
    }),
    adapter.on("tileLayerUnavailable", ({ layerId, tiles }) => {
      session.reportTilesUnavailable(drawnLayerId(layerId), tiles);
    }),
    adapter.on("tileLayerWrongFormat", ({ layerId, tiles }) => {
      session.reportTilesWrongFormat(drawnLayerId(layerId), tiles);
    }),
    adapter.on("tileLayerRecovered", ({ layerId, tiles }) => {
      session.reportTilesRecovered(drawnLayerId(layerId), tiles);
    }),
    adapter.on("featureClick", (tap) => {
      if (options.ignoreTaps) {
        return;
      }
      // One feature opens its card; several open a list to choose from. Either
      // cancels a raster lookup in flight, so its late answer cannot replace it.
      session.choose(tap.hits, { focus: true });
      options.onFeatureClick?.(tap);
    }),
  ];

  // Once taps mean something else (measuring, say), a raster layer's answer to
  // an earlier tap must not open a card over it.
  if (options.ignoreTaps) {
    session.cancelIdentify();
  }
  refresh();

  return {
    update(next) {
      if (stopped) {
        return;
      }
      const redraw =
        next.messages !== options.messages ||
        next.formatters !== options.formatters;
      const startsIgnoring = next.ignoreTaps && !options.ignoreTaps;
      options = next;
      if (startsIgnoring) {
        session.cancelIdentify();
      }
      if (redraw) {
        refresh();
      }
    },
    stop() {
      if (stopped) {
        return;
      }
      stopped = true;
      for (const stop of stops) {
        stop();
      }
      stopViewWatch?.();
      stopViewWatch = null;
      clearDrawn(adapter, drawn);
      drawn = new Map();
    },
  };
}
