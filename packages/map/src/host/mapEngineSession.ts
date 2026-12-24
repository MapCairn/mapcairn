// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  type MapAdapter,
  type MapClickEvent,
  MapEngineError,
  type MapProjection,
  type ViewState,
} from "@mapcairn/core";
import { setAttributeIfChanged } from "../lit/writeIfChanged";
import type { MapContextValue } from "./mapContextValue";

/** Zoom differences below this count as equal when deciding whether a limit is reached. */
const ZOOM_EPSILON = 1e-6;

/**
 * What the session tracks: the map context apart from the user zoom
 * subscription, which the map region adds because it also owns the zoom keys.
 */
export type MapEngineState = Omit<MapContextValue, "onUserZoom">;

/** What stays the same for the life of one session. */
export interface MapEngineConfig {
  readonly initialView: ViewState;
  /** Class name of the element the engine mounts into. */
  readonly engineClassName: string;
  /**
   * Called with the mounted adapter as soon as it is usable, and with null when
   * it is taken down, for event handlers that read the adapter outside the
   * session.
   */
  readonly adapterChanged: (adapter: MapAdapter | null) => void;
}

/** What the session is told on every render of whoever draws the map. */
export interface MapEngineInputs {
  /** Builds the adapter for each mount. A new one mounts again. */
  readonly createAdapter: () => MapAdapter;
  /**
   * The basemap to draw. A different one is swapped in on the mounted engine,
   * or, once a mount has failed to load a basemap or the engine has stopped,
   * mounted again.
   */
  readonly basemap: BasemapDefinition;
  /** Whether the engine animates its moves: off when the person asks for less motion. */
  readonly reducedMotion: boolean;
  /** The shape to draw the map as, flat or a globe, which the overlays read. */
  readonly projection: MapProjection;
  readonly onViewChange?: (view: ViewState) => void;
  readonly onEngineError?: (
    error: MapEngineError,
    basemap: BasemapDefinition,
  ) => void;
  /**
   * Called when a basemap swap has loaded, or a mount of the basemap asked for
   * after a failed mount or a stopped engine.
   */
  readonly onBasemapApplied?: (basemap: BasemapDefinition) => void;
  /** Called when a basemap swap failed; the map keeps `kept`. */
  readonly onBasemapError?: (
    error: MapEngineError,
    failed: BasemapDefinition,
    kept: BasemapDefinition,
  ) => void;
  /**
   * Called when every tile of the basemap the engine is drawing failed to
   * load and none loaded. The engine keeps working.
   */
  readonly onBasemapUnavailable?: (basemap: BasemapDefinition) => void;
  readonly onClick?: (event: MapClickEvent) => void;
  /**
   * Called on every `moveEnd`, before `onViewChange`, when a press starts on
   * an edit handle and when the engine is taken down. The host cancels a
   * pending long-press with it.
   */
  readonly onMoveEnd: () => void;
  /** Returns true when an engine click should be dropped (after a long-press). */
  readonly shouldDropClick: () => boolean;
  /** Called while the person zooms with a gesture the engine handles. */
  readonly onUserZoom: () => void;
}

/** The engine's life, as a store for whoever draws the map. */
export interface MapEngineSession {
  /** The same object until something changes. */
  getSnapshot(): MapEngineState;
  /** Calls `listener` after each change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /**
   * Takes what is true now: a new basemap, motion or shape is applied at once.
   * The snapshot takes a new projection or basemap in this call, so a reader
   * that calls it after drawing draws the old shape for one render before
   * the synchronous re-render that shows the new one.
   */
  update(inputs: MapEngineInputs): void;
  /**
   * Starts the engine in a fresh element in `slot`, and watches `host` for its
   * size. It does nothing before this, so it can be made where there is no DOM.
   */
  attach(host: HTMLElement, slot: HTMLElement): void;
  /** Takes the engine down and stops watching. {@link attach} starts it again. */
  detach(): void;
}

/** Turns any mount or basemap failure into the typed engine error. */
function toEngineError(reason: unknown): MapEngineError {
  if (reason instanceof MapEngineError) {
    return reason;
  }
  const detail = reason instanceof Error ? reason.message : String(reason);
  return new MapEngineError(
    "load-failed",
    `The map engine could not start: ${detail}`,
  );
}

/**
 * Owns the map engine's life with no framework: creates and mounts one
 * adapter, swaps basemaps on it with `setBasemap`, and tracks view, loading and
 * errors.
 *
 * @remarks
 * - The engine gets a fresh element, created here and appended to the slot,
 *   so whoever draws the region never renders into or reclasses engine DOM.
 * - The engine mounts once, and again only after a failed mount or a stopped
 *   engine, when it is retried or another basemap is asked for.
 *   A new mount starts from the last view the previous adapter reported
 *   (seeded from `initialView`), never from one that had not finished
 *   mounting. A basemap chosen while the engine is still mounting is applied
 *   as soon as the mount finishes.
 * - Every `mount` result is checked against a per-mount `canceled` flag, so
 *   late mounts are ignored. Taking the engine down always destroys the
 *   adapter, mounted or not.
 * - If focus was inside the engine element, it moves to the region before
 *   that element is removed, so it never falls back to the page body.
 * - Subscriptions are made before `mount`, because an engine may emit `load`
 *   while mounting.
 * - An engine that stops after it loaded (`fatalError`) is reported like a
 *   failed mount, through `error` and `onEngineError`.
 * - A mount that failed to load its basemap (`load-failed`, not a missing
 *   WebGL) is mounted again as soon as the caller asks for a different
 *   basemap, so a host can fall back from a basemap that cannot start to one
 *   that can. The same basemap is never mounted again by itself: that is
 *   `retry`.
 * - A basemap swap that fails is not an engine error: the adapter keeps the
 *   basemap that last loaded, so `error` stays null and `onBasemapError`
 *   names both. That kept basemap counts as applied again, so a caller that
 *   goes back to it causes no swap. Only the latest swap is reported, through
 *   `onBasemapApplied` or `onBasemapError`.
 */
export function createMapEngineSession(
  config: MapEngineConfig,
  first: MapEngineInputs,
): MapEngineSession {
  let inputs = first;
  let host: HTMLElement | undefined;
  let slot: HTMLElement | undefined;
  let observer: ResizeObserver | undefined;
  /** Takes down the engine that is mounted or mounting, if there is one. */
  let endMount: (() => void) | undefined;
  let adapter: MapAdapter | null = null;
  let hostElement: HTMLElement | null = null;
  /** The last view an adapter reported, which the next mount starts from. */
  let latestView = config.initialView;
  let view = config.initialView;
  let frame = 0;
  let zoomLimits = { min: 0, max: 0 };
  let loaded = false;
  let busy = false;
  let tileError = false;
  let error: MapEngineError | null = null;
  /** True from the engine's tile error until it next starts loading. */
  let cycleError = false;
  /** The id of the last basemap the engine was asked to draw. */
  let appliedId = "";
  /** Whether a basemap has been mounted, so that a different one is a swap. */
  let mountedBasemap = false;
  /** The basemap the engine last loaded: what a failed swap leaves on screen. */
  let loadedBasemap: BasemapDefinition | null = null;
  let basemapToken = 0;
  /** The basemap a failed mount was asked to draw, until a different one is asked for. */
  let failedMount: BasemapDefinition | null = null;
  /** The shape the engine was last given, so only a change redraws the overlays. */
  let drawnProjection = first.projection;
  let drawnMotion: boolean | undefined;
  const listeners = new Set<() => void>();

  const build = (): MapEngineState => {
    const minZoom = adapter ? zoomLimits.min : inputs.basemap.minZoom;
    const maxZoom = adapter ? zoomLimits.max : inputs.basemap.maxZoom;
    return {
      adapter,
      hostElement,
      view,
      projection: inputs.projection,
      minZoom,
      maxZoom,
      canZoomIn: view.zoom < maxZoom - ZOOM_EPSILON,
      canZoomOut: view.zoom > minZoom + ZOOM_EPSILON,
      loading: error === null && (adapter === null || !loaded || busy),
      tileError,
      error,
      retry,
      focusMap,
    };
  };
  let snapshot: MapEngineState;

  const emit = () => {
    snapshot = build();
    for (const listener of [...listeners]) {
      listener();
    }
  };

  function focusMap(): void {
    host?.focus({ preventScroll: true });
  }

  const scheduleView = () => {
    if (frame !== 0) {
      return;
    }
    frame = requestAnimationFrame(() => {
      frame = 0;
      view = latestView;
      emit();
    });
  };

  const writeZoom = (zoom: number) => {
    if (host) {
      setAttributeIfChanged(host, "data-zoom", zoom.toFixed(2));
    }
  };

  const applyBasemap = (target: MapAdapter, next: BasemapDefinition) => {
    basemapToken += 1;
    const token = basemapToken;
    appliedId = next.id;
    const isCurrent = () => token === basemapToken && adapter === target;
    cycleError = false;
    error = null;
    loaded = false;
    emit();
    target.setBasemap(next).then(
      () => {
        if (!isCurrent()) {
          return;
        }
        loadedBasemap = next;
        zoomLimits = { min: target.getMinZoom(), max: target.getMaxZoom() };
        emit();
        inputs.onBasemapApplied?.(next);
      },
      (reason: unknown) => {
        if (!isCurrent()) {
          return;
        }
        // Set by the mount, which always finishes before the first swap.
        const kept = loadedBasemap as BasemapDefinition;
        appliedId = kept.id;
        // The kept basemap was already drawn; the adapter reports its
        // reload through `loading`.
        loaded = true;
        zoomLimits = { min: target.getMinZoom(), max: target.getMaxZoom() };
        emit();
        inputs.onBasemapError?.(toEngineError(reason), next, kept);
      },
    );
  };

  /**
   * Swaps to the basemap that was asked for, if it is not the one drawn. Only a
   * new request or a finished mount asks, so a basemap that failed to load is
   * not tried again by the next render. An engine that has stopped cannot
   * swap, so a new one starts on it.
   */
  const swapToRequested = () => {
    if (!adapter || !mountedBasemap || appliedId === inputs.basemap.id) {
      return;
    }
    if (error !== null) {
      remountOnRequested();
      return;
    }
    applyBasemap(adapter, inputs.basemap);
  };

  /** Brings the mounted adapter, and a failed mount, up to date with the inputs. */
  const settle = () => {
    if (adapter && drawnMotion !== !inputs.reducedMotion) {
      drawnMotion = !inputs.reducedMotion;
      adapter.setAnimationEnabled(drawnMotion);
    }
    if (adapter && drawnProjection !== inputs.projection) {
      drawnProjection = inputs.projection;
      adapter.setProjection(inputs.projection);
      scheduleView();
    }
    // A different basemap after a mount that could not load one starts over.
    if (error !== null && failedMount && failedMount.id !== inputs.basemap.id) {
      failedMount = null;
      remountOnRequested();
    }
  };

  /**
   * Mounts a new adapter, with every subscription made first. `onMounted` is
   * told the basemap once it is drawn.
   */
  const startMount = (onMounted?: (drawn: BasemapDefinition) => void) => {
    if (!host || !slot) {
      return;
    }
    const region = host;
    const target = inputs.basemap;
    const mountedProjection = inputs.projection;
    const next = inputs.createAdapter();
    const element = document.createElement("div");
    element.className = config.engineClassName;
    slot.append(element);
    let canceled = false;
    cycleError = false;
    loaded = false;
    busy = false;
    tileError = false;
    error = null;
    emit();

    const follow = (moved: ViewState) => {
      latestView = moved;
      scheduleView();
    };
    const unsubscribe = [
      next.on("move", follow),
      next.on("rotate", follow),
      next.on("zoom", (moved) => {
        follow(moved);
        writeZoom(moved.zoom);
      }),
      next.on("moveEnd", (moved) => {
        follow(moved);
        writeZoom(moved.zoom);
        inputs.onMoveEnd();
        inputs.onViewChange?.(moved);
      }),
      next.on("click", (event) => {
        if (!inputs.shouldDropClick()) {
          inputs.onClick?.(event);
        }
      }),
      next.on("handleDrag", (drag) => {
        // A press held on an edit handle is not a long-press.
        if (drag.phase === "start") {
          inputs.onMoveEnd();
        }
      }),
      next.on("load", () => {
        loaded = true;
        if (!cycleError) {
          tileError = false;
        }
        emit();
      }),
      next.on("loading", (isLoading) => {
        busy = isLoading;
        if (isLoading) {
          cycleError = false;
        } else if (!cycleError) {
          tileError = false;
        }
        emit();
      }),
      next.on("tileError", () => {
        cycleError = true;
        tileError = true;
        emit();
      }),
      // The engine names the basemap, because the report can come before the
      // mount has resolved (MapLibre fires `load` and the first `idle` in one
      // render), when nothing here knows what is drawn yet.
      next.on("basemapUnavailable", (unavailable) => {
        inputs.onBasemapUnavailable?.(unavailable);
      }),
      next.on("userZoom", () => {
        inputs.onUserZoom();
      }),
      next.on("fatalError", (engineError) => {
        error = engineError;
        emit();
        inputs.onEngineError?.(engineError, inputs.basemap);
      }),
    ];

    next
      .mount(element, {
        view: latestView,
        basemap: target,
        reducedMotion: inputs.reducedMotion,
        projection: mountedProjection,
      })
      .then(
        () => {
          if (canceled) {
            return;
          }
          adapter = next;
          config.adapterChanged(next);
          mountedBasemap = true;
          appliedId = target.id;
          loadedBasemap = target;
          drawnProjection = mountedProjection;
          drawnMotion = undefined;
          next.setKeyboardEnabled(false);
          latestView = next.getView();
          view = latestView;
          writeZoom(latestView.zoom);
          zoomLimits = { min: next.getMinZoom(), max: next.getMaxZoom() };
          hostElement = element;
          emit();
          onMounted?.(target);
          swapToRequested();
          settle();
        },
        (reason: unknown) => {
          if (canceled) {
            return;
          }
          const engineError = toEngineError(reason);
          failedMount = engineError.kind === "load-failed" ? target : null;
          error = engineError;
          emit();
          inputs.onEngineError?.(engineError, target);
          settle();
        },
      );

    endMount = () => {
      canceled = true;
      for (const off of unsubscribe) {
        off();
      }
      cancelAnimationFrame(frame);
      frame = 0;
      inputs.onMoveEnd();
      if (adapter === next) {
        adapter = null;
        config.adapterChanged(null);
      }
      if (element.contains(document.activeElement)) {
        region.focus({ preventScroll: true });
      }
      next.destroy();
      element.remove();
      hostElement = null;
      mountedBasemap = false;
      emit();
    };
  };

  function remount(onMounted?: (drawn: BasemapDefinition) => void): void {
    endMount?.();
    endMount = undefined;
    startMount(onMounted);
  }

  /** Mounts again for another basemap, which counts as applied once it is drawn. */
  function remountOnRequested(): void {
    remount((drawn) => inputs.onBasemapApplied?.(drawn));
  }

  function retry(): void {
    if (error) {
      remount();
      return;
    }
    if (adapter) {
      applyBasemap(adapter, inputs.basemap);
    }
  }

  snapshot = build();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(next) {
      const basemapChanged = next.basemap !== inputs.basemap;
      inputs = next;
      if (basemapChanged) {
        swapToRequested();
      }
      settle();
      if (basemapChanged || next.projection !== snapshot.projection) {
        emit();
      }
    },
    attach(region, engineSlot) {
      host = region;
      slot = engineSlot;
      startMount();
      observer = new ResizeObserver(scheduleView);
      observer.observe(region);
    },
    detach() {
      observer?.disconnect();
      observer = undefined;
      endMount?.();
      endMount = undefined;
      host = undefined;
      slot = undefined;
    },
  };
}
