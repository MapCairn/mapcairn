// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceDetailError,
  announceDetailShown,
  announceFeaturesFound,
  announceIdentified,
  announceLayerOn,
  announceLayersTurnedBackOn,
  announceLayersTurnedOff,
  announceTilesRecovered,
  announceTilesSlow,
  announceTilesUnavailable,
  announceTilesWrongFormat,
  type Bounds,
  describeChosenTime,
  type IdentifyTarget,
  isRasterTileLayer,
  isVectorTileLayer,
  type LayerAttribution,
  type LayersUrlState,
  loadsFeatures,
  readyLayers,
  textOrMessage,
} from "@mapcairn/core";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useMessages, useOnline, useServices } from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import { type CatalogueView, catalogueView, loadFailed } from "./catalogueView";
import {
  applyCatalogue,
  type CatalogueNotice,
  initialState,
  reportedTilesFor,
  tilesOf,
  withControl,
  withEnabled,
  withIdentified,
  withLayersOff,
  withLoading,
  withOpened,
  withoutOffer,
  withUndone,
} from "./dataLayersState";
import {
  choicesOf,
  creditsOf,
  featuresFor,
  layerStates,
  selectedOf,
  stillOff,
  turnedOffOf,
  urlValueOf,
} from "./dataLayersView";
import {
  askableLayers,
  IdentifyRun,
  identifiableLayers,
  MAX_IDENTIFY_LAYERS,
  outcomeOf,
  stillCurrent,
} from "./identifyRun";
import { errorKind, type LayerStatus } from "./layerStatus";
import type {
  DataLayerState,
  DetailState,
  SelectedFeature,
  TurnedOff,
} from "./layerTypes";
import { loadOutcome } from "./loadOutcome";
import {
  type AnnouncedStates,
  type LimitedLayer,
  reportLoad,
  reportZoomLimits,
} from "./loadReport";
import {
  planLoads,
  rememberWindows,
  viewZoomLimit,
  type WantedLoad,
  wantedLoads,
} from "./loadRequests";
import { UndoCountdown } from "./undoCountdown";

export { IDENTIFY_TIMEOUT_MS, MAX_IDENTIFY_LAYERS } from "./identifyRun";
export { UNDO_TIMEOUT_MS } from "./undoCountdown";
export type {
  CatalogueView,
  DataLayerState,
  DetailState,
  LayerStatus,
  SelectedFeature,
  TurnedOff,
};

/** What a tap that asked raster layers came to. */
export interface IdentifyResult {
  /** How many layers were asked. Zero when none could be, and then nothing was requested. */
  readonly asked: number;
  /** How many features the layers that answered found, in all. */
  readonly found: number;
}

/** What can hold the countdown to an Undo offer's expiry: the pointer over its status, or focus inside it. */
export type UndoHolder = "pointer" | "focus";

/** What {@link useDataLayers} returns: the layers' state and every action on them. */
export interface DataLayers {
  /** Every registered layer, in catalogue order. Empty while the catalogue is loading or has failed. */
  readonly layers: readonly DataLayerState[];
  /** What the catalogue is doing besides holding layers: loading, failed, how many definitions it skipped, and how a refresh went. */
  readonly catalogue: CatalogueView;
  /**
   * Asks the catalogue to load again after a failed load or a failed refresh,
   * which the section's Try again does. It does nothing in any other state:
   * only the host refreshes a catalogue that is working.
   */
  retryCatalogue(): void;
  /** The feature whose card is open, or null when none is. */
  readonly selected: SelectedFeature | null;
  /**
   * The features a tap or the keyboard found together, when there were
   * several, so one can be chosen. Null when no list is open. The open card
   * offers a way back to it while it is.
   */
  readonly choices: readonly SelectedFeature[] | null;
  /** The affected area of the open card's feature, while it loads or is shown, or null. */
  readonly detail: DetailState | null;
  /** Grows each time opening a card asks for it to take focus (a tap on the map). */
  readonly focusRequest: number;
  /**
   * True from a request for the card to take focus until
   * {@link DataLayers.consumeFocus}. The section that shows the card is
   * unmounted whenever the sheet closes, so what has been acted on is kept
   * here: reopening the sheet later must not repeat it.
   */
  readonly focusPending: boolean;
  /** Marks the latest focus request as acted on. */
  readonly consumeFocus: () => void;
  /**
   * The layers part of the permalink: the layers that are on, and the
   * link's layers still waiting for a catalogue that is loading or has
   * failed, so writing the address does not erase them.
   */
  readonly urlValue: LayersUrlState;
  /** The credits of the layers that are on, for the map credits. */
  readonly credits: readonly LayerAttribution[];
  /** The clock the hook uses, for relative times in cards and lists. */
  readonly now: () => number;
  /** Turns a layer on or off. An unknown id, or a layer already in that state, is ignored. Turning a layer off closes its open card and list of choices. */
  setEnabled(id: string, enabled: boolean): void;
  /**
   * Turns several layers off as one change: one state update, so one redraw
   * and one address update, and one announcement ("3 layers turned off. Undo available"). Ids
   * that are not on, or not known, are ignored, and nothing happens when none
   * is on. Each layer's open card, list of choices and affected area
   * close as they do for a single layer. It offers {@link DataLayers.turnedOff}
   * for {@link UNDO_TIMEOUT_MS}, replacing any earlier offer. `group` says
   * which group's action asked, so the ui can tell a group's action from the
   * one for every layer; it is not words, and the ui finds the group to show
   * the Undo beside by {@link TurnedOff.ids}.
   */
  turnOff(ids: readonly string[], options?: { readonly group?: string }): void;
  /** The batch Undo would turn back on, or null when none is on offer (none yet, used, replaced, expired or every layer of it already on again). */
  readonly turnedOff: TurnedOff | null;
  /**
   * Turns back on the layers of the last {@link DataLayers.turnOff}, in one
   * change and one announcement. A layer's control values stay while it is
   * off, so they come back as they are. A layer that is on again, or no
   * longer in the catalogue, is skipped; the rest of what the person changed
   * meanwhile is left as it is. Does nothing when no offer is open.
   */
  undoTurnOff(): void;
  /** Pauses the offer's countdown while `by` is on its status. The countdown waits until every holder has released. */
  holdUndo(by: UndoHolder): void;
  /** Ends `by`'s hold; once none is left the countdown starts again, in full. */
  releaseUndo(by: UndoHolder): void;
  /** Sets one of a layer's controls (a date, a range, a choice) to a value, resolved against the definition. The value is kept while the layer is off. */
  setControl(id: string, controlId: string, value: string): void;
  /** Chooses how a layer's list is ordered, by the id of one of the sort options in its definition. */
  setSort(id: string, sortId: string): void;
  /** Loads a layer again after its load failed. It has no effect on a layer that loaded. */
  retry(id: string): void;
  /**
   * Records that a tile layer has had tiles asked for and none has loaded for
   * a long while, which `MapDataLayers` calls from the adapter's report. `tiles`
   * is the template those tiles came from: a report for anything but the
   * layer's current tiles, or for a layer that is off, is ignored, as is one
   * for tiles the layer already reported as slow or unavailable. The layer then
   * says it is still waiting, and announces it once in a message that is kept,
   * because the person turned the layer on and would otherwise see nothing,
   * until its tiles change, it is turned off, or a tile loads later (see
   * {@link DataLayers.reportTilesRecovered}).
   */
  reportTilesSlow(id: string, tiles: string): void;
  /**
   * Records that the map settled with none of a tile layer's tiles loaded,
   * which `MapDataLayers` calls from the adapter's report. `tiles` is the
   * template those tiles came from: a report for anything but the layer's
   * current tiles, or for a layer that is off, is ignored. The layer then
   * says so and announces it once, until its tiles change, it is turned off, or
   * a tile loads later (see {@link DataLayers.reportTilesRecovered}). It
   * replaces the status of a layer reported slow for the same tiles.
   */
  reportTilesUnavailable(id: string, tiles: string): void;
  /**
   * Records that the engine could not read the tiles of a vector tile layer in
   * the encoding its source declares, which `MapDataLayers` calls from the
   * adapter's report. `tiles` is the template those tiles came from: a report
   * for anything but the layer's current tiles, for a layer that is off or for
   * a layer that is not a vector tile layer is ignored. The layer then says its
   * tiles are in another format and announces it once, until its tiles change
   * or it is turned off.
   */
  reportTilesWrongFormat(id: string, tiles: string): void;
  /**
   * Records that a tile loaded for the `tiles` a layer had reported slow or
   * with no tiles, or a vector layer reported in another format, which
   * `MapDataLayers` calls from the adapter's report. The
   * layer's status goes and the layer says so once, politely, in a message
   * that is kept, so a later one such as the zoom level cannot replace it. A
   * recovery for any other tiles, or for a layer that is not showing the
   * status, is ignored.
   */
  reportTilesRecovered(id: string, tiles: string): void;
  /**
   * Opens a feature's card, or closes it (and any list) with `null`. A card
   * opened without `keepChoices` also closes the list of features found
   * together.
   */
  select(
    layerId: string,
    featureId: string | null,
    options?: {
      readonly focus?: boolean;
      /** Keeps the list of features found together open behind the card. */
      readonly keepChoices?: boolean;
    },
  ): void;
  /**
   * Handles several features found at once (a tap or the keyboard route):
   * with one it opens its card, with more it opens the list to choose from,
   * and with none it does nothing. Features no loaded layer has are dropped.
   */
  choose(
    hits: readonly { readonly layerId: string; readonly featureId: string }[],
    options?: { readonly focus?: boolean },
  ): void;
  /**
   * Asks the raster layers that answer a tap what is at a place, and opens
   * what they find: one feature opens its card, several open the list to
   * choose from, and none leaves an open card alone.
   *
   * It asks each layer that is on, has an `identify` block, shows imagery and
   * whose `bounds` hold the place, at most {@link MAX_IDENTIFY_LAYERS} in
   * catalogue order. The requests start together, each with
   * {@link IDENTIFY_TIMEOUT_MS} to answer. It waits for all of them, changes
   * the state once and says one message: how many were found, which layers
   * did not answer, and how many it asked when the cap held some back. A
   * layer that did not answer leaves what it showed before as it was.
   *
   * Resolves with how many layers were asked and how many features they
   * found, or with null when this tap was replaced or cancelled before it
   * settled, which opens and says nothing. When no layer can be asked it
   * resolves at once with `asked` of zero, changes nothing and says nothing,
   * so the caller can fall back to its own message. Starting a tap cancels the
   * one in flight.
   */
  identifyAt(
    target: IdentifyTarget,
    options?: { readonly focus?: boolean },
  ): Promise<IdentifyResult | null>;
  /**
   * Cancels the tap in flight, if there is one: its requests are aborted and it
   * opens and says nothing. Returns whether there was one. The host calls it
   * when the person leaves the plain map (another surface opens, taps stop
   * meaning "look here", a long press), and Escape calls it before it closes
   * anything. A layer turned off, whose tiles change, or an unmount cancels
   * what concerns it without a call, and so does opening a card or a list
   * with {@link DataLayers.select} or {@link DataLayers.choose}.
   */
  cancelIdentify(): boolean;
  /**
   * True from the start of {@link DataLayers.identifyAt} until it settles or is
   * cancelled. It is the status data for a "looking up" line, which waits a
   * moment before it shows so a quick answer never flickers.
   */
  readonly identifying: boolean;
  /** Closes the open card and returns to the list of features found together. */
  backToChoices(options?: { readonly focus?: boolean }): void;
  /**
   * Tells layers what the map shows, once it has settled: the visible box and
   * the normalised zoom. A query layer asks for the features in a window
   * around it. A layer with a zoom window in its definition (a query layer's
   * `minzoom`, a vector tile layer's `minzoom` and `maxzoom`) says which
   * level to zoom to when the zoom is outside it.
   */
  setView(area: Bounds, zoom: number): void;
  /** Asks the layer's provider for the affected area of a loaded feature, replacing any area already shown or being fetched. An unknown layer or feature is ignored. */
  showDetail(layerId: string, featureId: string): void;
  /** Closes the affected area and cancels its request if it is still running. */
  hideDetail(): void;
}

/** Options for {@link useDataLayers}. */
export interface UseDataLayersOptions {
  /**
   * Layers and control values from a permalink. Control values are resolved
   * against each layer's definition, so an invalid one becomes the default.
   * A layer the catalogue has not got is dropped. A catalogue that is still
   * loading has no layers yet, so the link's layers wait for its first list
   * and stay in {@link DataLayers.urlValue} meanwhile; one that is not there
   * when the list arrives is dropped then, and said once, for good. The ids
   * the link carried past its limit (`initial.dropped`) are said in the same
   * message.
   */
  readonly initial?: LayersUrlState;
  /** The clock. Defaults to `Date.now`. */
  readonly now?: () => number;
}

/**
 * The state of every data layer and the actions on it, driven entirely by
 * the definitions in the catalogue: nothing here names a layer. It reads the
 * catalogue as a store, so the layers appear when a catalogue that loads
 * becomes ready; while it is loading or has failed there are none, and the
 * layers a link names wait for the first list. Each list that arrives is
 * reconciled with the choices in the same render, before anything is drawn
 * or requested: a layer that arrives has its controls' defaults, one that
 * changed keeps the values that are still valid, and an enabled one that went
 * is turned off as `setEnabled(id, false)` turns it off and said once.
 *
 * @remarks Nothing is requested until a layer is turned on. A feed layer is
 *   loaded on enable, on a control change and on retry; the request for the
 *   previous URL is cancelled. Tile layers need no request here: the map
 *   draws their tiles, and says through `reportTilesSlow` when none has
 *   loaded for a long while, `reportTilesUnavailable` when the map settled
 *   with none loaded and `reportTilesRecovered` when one loads later. Loads,
 *   empty feeds and failures are announced once each through the shared live
 *   region, failures assertively and a tile layer that is slow or has no
 *   tiles, and its recovery, politely. Turning a layer off clears its features, its open card
 *   and its affected area.
 */
export function useDataLayers(options: UseDataLayersOptions = {}): DataLayers {
  const { layers: catalogue, layerSource } = useServices();
  const { language } = useMessages();
  const collator = useMemo(() => new Intl.Collator(language), [language]);
  const announce = useAnnounce();
  const now = useCallback(() => (options.now ?? Date.now)(), [options.now]);
  // Read when a load fails, not when it starts, and kept out of the load
  // effect's dependencies so the connection coming and going starts no load.
  const onlineRef = useLatestRef(useOnline());
  const isOffline = useCallback(() => !onlineRef.current, [onlineRef]);
  const catalogueState = useSyncExternalStore(
    catalogue.subscribe,
    catalogue.getState,
    catalogue.getState,
  );
  const definitions = readyLayers(catalogueState);
  // Fixed at mount: only a catalogue that was not ready then makes a note of a
  // link layer it does not have, or says its first list is empty.
  const [awaited] = useState(catalogueState.status !== "ready");
  const [stored, setState] = useState(() =>
    initialState(options.initial, catalogueState, awaited, now()),
  );
  // A new catalogue state is taken in during this render, so no render sees
  // its layers before their controls and choices are in step with them.
  let state = stored;
  if (stored.reconciled !== catalogueState) {
    state = applyCatalogue(stored, catalogueState, awaited, now());
    setState(state);
  }
  const statusView = useMemo(
    () => catalogueView(catalogueState, awaited),
    [catalogueState, awaited],
  );
  const retryCatalogue = useCallback(() => {
    if (loadFailed(catalogue.getState())) {
      void catalogue.refresh();
    }
  }, [catalogue]);
  /**
   * What the handlers below read. It follows the last committed state, set in
   * a layout effect so a render React throws away (a transition that
   * suspends) never leaves its state here, and before any effect of the
   * same commit runs. A layout effect of a child that calls a handler in the
   * same commit would still see the previous state; the handlers are only
   * called from events and the map's callbacks.
   */
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);
  const requests = useRef(
    new Map<string, { key: string; controller: AbortController }>(),
  );
  /** The request key each layer last settled for, so a settled layer is not loaded again. */
  const loadedKeys = useRef(new Map<string, string>());
  /** The window each query layer last asked for, remembered once its request is committed. */
  const queryWindows = useRef(new Map<string, Bounds>());
  const announcedStates = useRef<AnnouncedStates>(new Map());
  const detailRequest = useRef<AbortController | null>(null);
  /** The tap in flight, if there is one. */
  const identifyRun = useRef<IdentifyRun | null>(null);

  const byId = useMemo(
    () => new Map(definitions.map((definition) => [definition.id, definition])),
    [definitions],
  );

  const wanted = wantedLoads({
    enabled: state.enabled,
    definitions: byId,
    controls: state.controls,
    retries: state.retries,
    view: state.view,
    windows: queryWindows.current,
    now: now(),
  });
  const signature = wanted.map(({ id, key }) => `${id} ${key}`).join("\n");

  // Layers outside their zoom window, so each is told once which way to zoom.
  const limited = state.enabled.flatMap((id): LimitedLayer[] => {
    const definition = byId.get(id);
    const limit = definition && viewZoomLimit(definition, state.view);
    return definition && limit ? [{ definition, limit }] : [];
  });
  const limitedSignature = limited
    .map(({ definition, limit }) => `${definition.id} ${limit.kind}`)
    .join("\n");

  // A tap's request for a layer that has been turned off, left the catalogue or
  // changed its tiles in the meantime is aborted: what it would find describes
  // imagery that is no longer shown.
  const identifiable = identifiableLayers({
    definitions,
    enabled: state.enabled,
    controls: state.controls,
    now: now(),
  });
  const identifiableSignature = identifiable
    .map(({ definition, tiles }) => `${definition.id} ${tiles}`)
    .join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature is the trigger; everything else is read through refs or is stable.
  useEffect(() => {
    identifyRun.current?.abortStale(
      new Map(
        identifiable.map(({ definition, tiles }) => [definition.id, tiles]),
      ),
    );
  }, [identifiableSignature]);

  // Remembers the windows asked for, and forgets those of layers that no
  // longer ask (turned off, or too far out). It runs after every commit: that
  // is cheap, and it needs no dependency list to keep in step with `wanted`.
  useEffect(() => {
    rememberWindows(queryWindows.current, wanted);
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: the signatures are the triggers; everything else is read through refs or is stable.
  useEffect(() => {
    reportZoomLimits(limited, announcedStates.current, announce);
  }, [limitedSignature]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the signature is the trigger; everything else is read through refs or is stable.
  useEffect(() => {
    /** Starts one load, shows the layer as loading, and settles it when the source answers. */
    const startLoad = (load: WantedLoad) => {
      const { id, key, definition } = load;
      const controller = new AbortController();
      requests.current.set(id, { key, controller });
      setState((current) => withLoading(current, load));
      void loadOutcome(
        layerSource,
        load,
        now,
        controller.signal,
        isOffline,
      ).then((outcome) => {
        // A load that was cancelled or replaced meanwhile is neither shown nor said.
        if (!outcome || requests.current.get(id)?.controller !== controller) {
          return;
        }
        requests.current.delete(id);
        loadedKeys.current.set(id, key);
        setState((current) => ({
          ...current,
          results: { ...current.results, [id]: outcome.result },
        }));
        reportLoad(
          definition,
          outcome.spoken,
          announcedStates.current,
          announce,
        );
      });
    };

    const plan = planLoads(wanted, requests.current, loadedKeys.current);
    for (const id of plan.cancel) {
      requests.current.get(id)?.controller.abort();
      requests.current.delete(id);
    }
    for (const id of plan.forget) {
      loadedKeys.current.delete(id);
    }
    for (const load of plan.start) {
      startLoad(load);
    }
  }, [signature]);

  // The offer to undo lets go after UNDO_TIMEOUT_MS, counted from when it was
  // made, and waits while the person is on it. It is state, not a ui timer:
  // the section unmounts when the sheet closes, and a stale offer must not
  // be there when it opens again.
  const offer = state.undo;
  const [undoHolds, setUndoHolds] = useState<Record<UndoHolder, boolean>>({
    pointer: false,
    focus: false,
  });
  const undoHeld = undoHolds.pointer || undoHolds.focus;
  useEffect(() => {
    const countdown = new UndoCountdown((expired) =>
      setState((previous) => withoutOffer(previous, expired)),
    );
    countdown.sync(offer, undoHeld);
    return () => countdown.dispose();
  }, [offer, undoHeld]);

  useEffect(
    () => () => {
      for (const request of requests.current.values()) {
        request.controller.abort();
      }
      requests.current.clear();
      detailRequest.current?.abort();
      identifyRun.current?.cancel();
      identifyRun.current = null;
    },
    [],
  );

  /** Drops what the hook holds outside the state for these layers: their open request for an affected area, and what they last said. */
  const forgetLayers = useCallback((ids: ReadonlySet<string>) => {
    const detail = stateRef.current.detail;
    if (detail && ids.has(detail.layerId)) {
      detailRequest.current?.abort();
    }
    for (const id of ids) {
      announcedStates.current.delete(id);
    }
  }, []);

  // Says a change to the catalogue, once, and lets go of what the layers that
  // went had in flight. The change is in the state, not in the render that
  // found it, so a render that React repeats or throws away says nothing.
  const spokenNotice = useRef<CatalogueNotice | null>(null);
  const notice = state.notice;
  useEffect(() => {
    if (!notice || spokenNotice.current === notice) {
      return;
    }
    spokenNotice.current = notice;
    // The change already closed the affected area of a layer that went, so no
    // request for an area should stay open.
    if (stateRef.current.detail === null) {
      detailRequest.current?.abort();
    }
    forgetLayers(new Set(notice.gone));
    announce(notice.message, {
      priority: notice.priority,
      keep: notice.keep,
    });
  }, [notice, forgetLayers, announce]);

  const setEnabled = useCallback(
    (id: string, enabled: boolean) => {
      const definition = byId.get(id);
      const current = stateRef.current;
      if (!definition || current.enabled.includes(id) === enabled) {
        return;
      }
      const ids = new Set([id]);
      forgetLayers(ids);
      setState((previous) => withEnabled(previous, id, enabled));
      if (enabled && !loadsFeatures(definition)) {
        announce(announceLayerOn(textOrMessage(definition.name)), {
          priority: "polite",
          keep: true,
        });
      }
    },
    [announce, byId, forgetLayers],
  );

  const turnOff = useCallback(
    (ids: readonly string[], offOptions: { readonly group?: string } = {}) => {
      const current = stateRef.current;
      const leaving = new Set(
        ids.filter((id) => byId.has(id) && current.enabled.includes(id)),
      );
      if (leaving.size === 0) {
        return;
      }
      forgetLayers(leaving);
      setState((previous) =>
        withLayersOff(previous, leaving, offOptions.group ?? null),
      );
      announce(announceLayersTurnedOff(leaving.size), {
        priority: "polite",
        keep: true,
      });
    },
    [announce, byId, forgetLayers],
  );

  const undoTurnOff = useCallback(() => {
    const { undo, enabled } = stateRef.current;
    if (!undo) {
      return;
    }
    const returning = stillOff(undo, enabled, byId);
    forgetLayers(new Set(returning));
    // Read from `previous`, so two calls before a render add nothing twice.
    setState((previous) => withUndone(previous, undo, byId));
    if (returning.length > 0) {
      announce(announceLayersTurnedBackOn(returning.length), {
        priority: "polite",
        keep: true,
      });
    }
  }, [announce, byId, forgetLayers]);

  const holdUndo = useCallback(
    (by: UndoHolder) => setUndoHolds((holds) => ({ ...holds, [by]: true })),
    [],
  );
  const releaseUndo = useCallback(
    (by: UndoHolder) => setUndoHolds((holds) => ({ ...holds, [by]: false })),
    [],
  );

  const setControl = useCallback(
    (id: string, controlId: string, value: string) => {
      const definition = byId.get(id);
      if (!definition) {
        return;
      }
      setState((previous) =>
        withControl(previous, definition, controlId, value, now()),
      );
    },
    [byId, now],
  );

  const reportTilesSlow = useCallback(
    (id: string, tiles: string) => {
      const definition = byId.get(id);
      const current = stateRef.current;
      if (
        !definition ||
        !isRasterTileLayer(definition) ||
        !current.enabled.includes(id) ||
        current.tilesSlow[id] === tiles ||
        current.tilesUnavailable[id] === tiles
      ) {
        return;
      }
      if (tilesOf(definition, current.controls[id] ?? {}, now()) !== tiles) {
        return;
      }
      setState((previous) => ({
        ...previous,
        tilesSlow: { ...previous.tilesSlow, [id]: tiles },
      }));
      announce(announceTilesSlow(textOrMessage(definition.name)), {
        priority: "polite",
        keep: true,
      });
    },
    [announce, byId, now],
  );

  const reportTilesUnavailable = useCallback(
    (id: string, tiles: string) => {
      const definition = byId.get(id);
      const current = stateRef.current;
      if (
        !definition ||
        !isRasterTileLayer(definition) ||
        !current.enabled.includes(id) ||
        current.tilesUnavailable[id] === tiles
      ) {
        return;
      }
      const controls = current.controls[id] ?? {};
      if (tilesOf(definition, controls, now()) !== tiles) {
        return;
      }
      setState((previous) => ({
        ...previous,
        tilesUnavailable: { ...previous.tilesUnavailable, [id]: tiles },
        tilesSlow: reportedTilesFor(previous.tilesSlow, id, null),
      }));
      announce(
        announceTilesUnavailable(
          textOrMessage(definition.name),
          describeChosenTime(definition, controls),
        ),
        { priority: "polite" },
      );
    },
    [announce, byId, now],
  );

  const reportTilesWrongFormat = useCallback(
    (id: string, tiles: string) => {
      const definition = byId.get(id);
      const current = stateRef.current;
      if (
        !definition ||
        !isVectorTileLayer(definition) ||
        !current.enabled.includes(id) ||
        current.tilesWrongFormat[id] === tiles
      ) {
        return;
      }
      if (tilesOf(definition, current.controls[id] ?? {}, now()) !== tiles) {
        return;
      }
      setState((previous) => ({
        ...previous,
        tilesWrongFormat: { ...previous.tilesWrongFormat, [id]: tiles },
      }));
      announce(announceTilesWrongFormat(textOrMessage(definition.name)), {
        priority: "polite",
      });
    },
    [announce, byId, now],
  );

  const reportTilesRecovered = useCallback(
    (id: string, tiles: string) => {
      const definition = byId.get(id);
      const current = stateRef.current;
      if (
        !definition ||
        (current.tilesUnavailable[id] !== tiles &&
          current.tilesSlow[id] !== tiles &&
          current.tilesWrongFormat[id] !== tiles)
      ) {
        return;
      }
      setState((previous) => ({
        ...previous,
        tilesUnavailable: reportedTilesFor(previous.tilesUnavailable, id, null),
        tilesSlow: reportedTilesFor(previous.tilesSlow, id, null),
        tilesWrongFormat: reportedTilesFor(previous.tilesWrongFormat, id, null),
      }));
      announce(announceTilesRecovered(textOrMessage(definition.name)), {
        priority: "polite",
        keep: true,
      });
    },
    [announce, byId],
  );

  const setSort = useCallback((id: string, sortId: string) => {
    setState((previous) => ({
      ...previous,
      sorts: { ...previous.sorts, [id]: sortId },
    }));
  }, []);

  const retry = useCallback((id: string) => {
    setState((previous) => ({
      ...previous,
      retries: { ...previous.retries, [id]: (previous.retries[id] ?? 0) + 1 },
    }));
  }, []);

  /** Cancels the tap in flight, and reports whether there was one. */
  const cancelIdentify = useCallback((): boolean => {
    const run = identifyRun.current;
    if (!run) {
      return false;
    }
    identifyRun.current = null;
    run.cancel();
    setState((previous) =>
      previous.identifying ? { ...previous, identifying: false } : previous,
    );
    return true;
  }, []);

  const select = useCallback(
    (
      layerId: string,
      featureId: string | null,
      selectOptions: {
        readonly focus?: boolean;
        readonly keepChoices?: boolean;
      } = {},
    ) => {
      // A card opened another way wins over a lookup still waiting: its late
      // answer must not replace the card or take focus from it.
      if (featureId !== null) {
        cancelIdentify();
      }
      setState((previous) => {
        const snapshot =
          featureId === null
            ? undefined
            : featuresFor(
                previous.identified,
                layerId,
                previous.results[layerId]?.features,
              )?.find((item) => item.id === featureId);
        return {
          ...previous,
          selection:
            featureId === null
              ? null
              : { layerId, featureId, ...(snapshot ? { snapshot } : {}) },
          choices:
            featureId !== null && selectOptions.keepChoices
              ? previous.choices
              : null,
          focusRequest: previous.focusRequest + (selectOptions.focus ? 1 : 0),
        };
      });
    },
    [cancelIdentify],
  );

  const choose = useCallback(
    (
      hits: readonly { readonly layerId: string; readonly featureId: string }[],
      chooseOptions: { readonly focus?: boolean } = {},
    ) => {
      const { results } = stateRef.current;
      const seen = new Set<string>();
      const found = hits.filter((hit) => {
        const key = `${hit.layerId}\u0000${hit.featureId}`;
        if (
          seen.has(key) ||
          !results[hit.layerId]?.features.some(
            (item) => item.id === hit.featureId,
          )
        ) {
          return false;
        }
        seen.add(key);
        return true;
      });
      const [only] = found;
      if (!only) {
        return;
      }
      if (found.length === 1) {
        select(only.layerId, only.featureId, chooseOptions);
        return;
      }
      cancelIdentify();
      setState((previous) =>
        withOpened(previous, found, chooseOptions.focus === true),
      );
      announce(announceFeaturesFound(found.length), {
        priority: "polite",
        keep: true,
      });
    },
    [announce, cancelIdentify, select],
  );

  const identifyAt = useCallback(
    async (
      target: IdentifyTarget,
      identifyOptions: { readonly focus?: boolean } = {},
    ): Promise<IdentifyResult | null> => {
      cancelIdentify();
      const current = stateRef.current;
      const available = askableLayers(
        identifiableLayers({
          definitions,
          enabled: current.enabled,
          controls: current.controls,
          now: now(),
        }),
        current.tilesUnavailable,
        target.latlng,
      );
      const asking = available.slice(0, MAX_IDENTIFY_LAYERS);
      if (asking.length === 0) {
        return { asked: 0, found: 0 };
      }
      const run = new IdentifyRun();
      identifyRun.current = run;
      setState((previous) => ({ ...previous, identifying: true }));
      const answers = await Promise.all(
        asking.map((layer) => run.ask(layerSource, layer, target, now())),
      );
      if (identifyRun.current !== run) {
        return null;
      }
      identifyRun.current = null;
      // A layer turned off or re-timed while another was still held may have
      // answered before the change, and its answer no longer describes the map.
      const latest = stateRef.current;
      const shown = new Map(
        identifiableLayers({
          definitions,
          enabled: latest.enabled,
          controls: latest.controls,
          now: now(),
        }).map(({ definition, tiles }) => [definition.id, tiles]),
      );
      const outcome = outcomeOf(stillCurrent(answers, shown), available.length);
      if (!outcome) {
        setState((previous) => ({ ...previous, identifying: false }));
        return null;
      }
      setState((previous) =>
        withIdentified(
          previous,
          outcome.entries,
          outcome.hits,
          identifyOptions.focus === true,
        ),
      );
      const said = announceIdentified(outcome.report);
      if (said) {
        announce(said.message, { priority: said.priority, keep: true });
      }
      return { asked: outcome.report.asked, found: outcome.report.found };
    },
    [announce, cancelIdentify, definitions, layerSource, now],
  );

  const backToChoices = useCallback(
    (backOptions: { readonly focus?: boolean } = {}) => {
      setState((previous) =>
        previous.choices
          ? {
              ...previous,
              selection: null,
              detail: null,
              focusRequest: previous.focusRequest + (backOptions.focus ? 1 : 0),
            }
          : previous,
      );
    },
    [],
  );

  const setView = useCallback((area: Bounds, zoom: number) => {
    setState((previous) => {
      const last = previous.view;
      return last &&
        last.zoom === zoom &&
        last.area.west === area.west &&
        last.area.south === area.south &&
        last.area.east === area.east &&
        last.area.north === area.north
        ? previous
        : { ...previous, view: { area, zoom } };
    });
  }, []);

  const consumeFocus = useCallback(() => {
    setState((previous) =>
      previous.focusHandled === previous.focusRequest
        ? previous
        : { ...previous, focusHandled: previous.focusRequest },
    );
  }, []);

  const hideDetail = useCallback(() => {
    detailRequest.current?.abort();
    detailRequest.current = null;
    setState((previous) => ({ ...previous, detail: null }));
  }, []);

  const showDetail = useCallback(
    (layerId: string, featureId: string) => {
      const definition = byId.get(layerId);
      const feature = stateRef.current.results[layerId]?.features.find(
        (item) => item.id === featureId,
      );
      if (!definition || !feature) {
        return;
      }
      detailRequest.current?.abort();
      const controller = new AbortController();
      detailRequest.current = controller;
      const finish = (detail: Partial<DetailState>) => {
        if (detailRequest.current !== controller) {
          return;
        }
        setState((previous) =>
          previous.detail
            ? { ...previous, detail: { ...previous.detail, ...detail } }
            : previous,
        );
      };
      setState((previous) => ({
        ...previous,
        detail: { layerId, featureId, status: "loading", shapes: [] },
      }));
      layerSource
        .loadDetail({ definition, feature, signal: controller.signal })
        .then(
          (shapes) => {
            finish({ status: "shown", shapes });
            announce(announceDetailShown(String(feature.fields.title ?? "")), {
              priority: "polite",
            });
          },
          (error: unknown) => {
            if (errorKind(error) === "aborted" || controller.signal.aborted) {
              return;
            }
            finish({ status: "error", shapes: [] });
            announce(announceDetailError(), { priority: "assertive" });
          },
        );
    },
    [announce, byId, layerSource],
  );

  const layers = useMemo(
    () => layerStates(definitions, state, collator),
    [collator, definitions, state],
  );

  const selected = useMemo(
    () => selectedOf(layers, state.identified, state.selection),
    [layers, state.identified, state.selection],
  );

  const choices = useMemo(
    () => choicesOf(layers, state.identified, state.choices),
    [layers, state.identified, state.choices],
  );

  const turnedOff = useMemo(
    () => turnedOffOf(offer, state.enabled, byId),
    [offer, state.enabled, byId],
  );

  const urlValue = useMemo(
    () => urlValueOf(state.enabled, state.controls, state.link),
    [state.enabled, state.controls, state.link],
  );

  const year = String(new Date(now()).getUTCFullYear());
  const credits = useMemo(
    () => creditsOf(state.enabled, byId, year),
    [state.enabled, byId, year],
  );

  return {
    layers,
    catalogue: statusView,
    retryCatalogue,
    selected,
    choices,
    detail: state.detail,
    focusRequest: state.focusRequest,
    focusPending: state.focusRequest > state.focusHandled,
    consumeFocus,
    urlValue,
    credits,
    now,
    setEnabled,
    turnOff,
    turnedOff,
    undoTurnOff,
    holdUndo,
    releaseUndo,
    setControl,
    setSort,
    retry,
    reportTilesSlow,
    reportTilesUnavailable,
    reportTilesWrongFormat,
    reportTilesRecovered,
    select,
    choose,
    identifyAt,
    cancelIdentify,
    identifying: state.identifying,
    backToChoices,
    setView,
    showDetail,
    hideDetail,
  };
}
