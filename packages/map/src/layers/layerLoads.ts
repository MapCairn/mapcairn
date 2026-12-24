// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Bounds, LayerSource } from "@mapcairn/core";
import type { Announce } from "../ui/LiveRegion";
import { type SessionState, withLoading } from "./dataLayersState";
import { loadOutcome } from "./loadOutcome";
import {
  type AnnouncedStates,
  type LimitedLayer,
  reportLoad,
  reportZoomLimits,
} from "./loadReport";
import { planLoads, rememberWindows, type WantedLoad } from "./loadRequests";

/** What a {@link LayerLoads} reads and changes. */
export interface LayerLoadsInputs {
  /** Where each feed and query layer's features come from. */
  readonly layerSource: LayerSource;
  /** Changes the layers' state. */
  readonly update: (change: (state: SessionState) => SessionState) => void;
  /** The clock, in epoch milliseconds. */
  readonly now: () => number;
  /** Whether the device is offline, read when a load fails rather than when it starts. */
  readonly isOffline: () => boolean;
  /** Says what a load found through the app-wide announcer. */
  readonly announce: () => Announce;
}

/** The requests for the layers that are on, what each last said, and the windows the query layers asked for. */
export interface LayerLoads {
  /** The window each query layer last asked for, which {@link LayerLoads.remember} keeps. */
  readonly windows: ReadonlyMap<string, Bounds>;
  /**
   * Keeps the windows `wanted` asks for, and forgets those of layers that no
   * longer ask for one (turned off, or too far out).
   */
  readonly remember: (wanted: readonly WantedLoad[]) => void;
  /**
   * Makes the requests match `wanted`: cancels one whose key is no longer
   * wanted, forgets a settled key no longer wanted, and starts a load for each
   * layer with neither in flight nor settled. A started load shows the layer as
   * loading, settles it when the source answers, and says what it found once;
   * one that was canceled or replaced meanwhile shows and says nothing.
   */
  readonly sync: (wanted: readonly WantedLoad[]) => void;
  /** Tells each layer outside its zoom window which way to zoom, once until it says something else. */
  readonly reportZoomLimits: (limited: readonly LimitedLayer[]) => void;
  /**
   * Lets go of what these layers last said and loaded, and cancels what they
   * have in flight, so they load and say it again when it next applies.
   */
  readonly forget: (ids: Iterable<string>) => void;
  /** Cancels every request in flight and forgets them, which leaves what settled as it is. */
  readonly dispose: () => void;
}

/** Makes a {@link LayerLoads} with nothing in flight. */
export function createLayerLoads(inputs: LayerLoadsInputs): LayerLoads {
  const requests = new Map<
    string,
    { readonly key: string; readonly controller: AbortController }
  >();
  /** The request key each layer last settled for, so a settled layer is not loaded again. */
  const loadedKeys = new Map<string, string>();
  const windows = new Map<string, Bounds>();
  const announced: AnnouncedStates = new Map();

  /** The refresh count each layer last settled for, so every load for a newer count, a replacement of a canceled one included, asks for fresh data until one is answered. */
  const servedRefreshes = new Map<string, number>();

  /** Starts one load, shows the layer as loading, and settles it when the source answers. */
  function startLoad(load: WantedLoad): void {
    const { id, key, definition } = load;
    const controller = new AbortController();
    requests.set(id, { key, controller });
    const refreshing = load.refreshes > (servedRefreshes.get(id) ?? 0);
    inputs.update((current) => withLoading(current, load, refreshing));
    void loadOutcome(
      inputs.layerSource,
      refreshing ? { ...load, fresh: true } : load,
      inputs.now,
      controller.signal,
      inputs.isOffline,
    ).then((outcome) => {
      // A load that was canceled or replaced meanwhile is neither shown nor said.
      if (!outcome || requests.get(id)?.controller !== controller) {
        return;
      }
      requests.delete(id);
      loadedKeys.set(id, key);
      servedRefreshes.set(id, load.refreshes);
      inputs.update((current) => ({
        ...current,
        results: { ...current.results, [id]: outcome.result },
      }));
      reportLoad(definition, outcome.spoken, announced, inputs.announce());
    });
  }

  return {
    windows,
    remember: (wanted) => rememberWindows(windows, wanted),
    sync(wanted) {
      const plan = planLoads(wanted, requests, loadedKeys);
      for (const id of plan.cancel) {
        requests.get(id)?.controller.abort();
        requests.delete(id);
      }
      for (const id of plan.forget) {
        loadedKeys.delete(id);
      }
      for (const load of plan.start) {
        startLoad(load);
      }
    },
    reportZoomLimits: (limited) =>
      reportZoomLimits(limited, announced, inputs.announce()),
    forget(ids) {
      for (const id of ids) {
        announced.delete(id);
        loadedKeys.delete(id);
        requests.get(id)?.controller.abort();
        requests.delete(id);
      }
    },
    dispose() {
      for (const request of requests.values()) {
        request.controller.abort();
      }
      requests.clear();
    },
  };
}
