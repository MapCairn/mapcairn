// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceFeaturesFound,
  announceLayerOn,
  announceLayersTurnedBackOn,
  announceLayersTurnedOff,
  announceTilesRecovered,
  announceTilesSlow,
  announceTilesUnavailable,
  announceTilesWrongFormat,
  type Bounds,
  type CatalogueState,
  describeChosenTime,
  type IdentifyTarget,
  isRasterTileLayer,
  isVectorTileLayer,
  type LayerCatalogue,
  type LayerDefinition,
  type LayerSource,
  type LayersUrlState,
  loadsFeatures,
  readyLayers,
  textOrMessage,
} from "@mapcairn/core";
import { createSessionStore } from "../session/sessionPlumbing";
import type { Announce, AnnounceOptions } from "../ui/LiveRegion";
import { loadFailed } from "./catalogueView";
import {
  applyCatalogue,
  type CatalogueNotice,
  initialState,
  reportedTilesFor,
  type SessionState,
  tilesOf,
  withControl,
  withEnabled,
  withLayersOff,
  withOpened,
  withoutOffer,
  withUndone,
} from "./dataLayersState";
import { featuresFor, stillOff } from "./dataLayersView";
import { createDetailRequest } from "./detailRequest";
import { identifiableLayers } from "./identifyRun";
import { createIdentifyTap, type IdentifyResult } from "./identifyTap";
import { createLayerLoads } from "./layerLoads";
import type { LimitedLayer } from "./loadReport";
import { viewZoomLimit, wantedLoads } from "./loadRequests";
import { startUndoCountdown, type UndoHolder } from "./undoCountdown";

/** Who holds the countdown to an Undo offer's expiry now. */
export type UndoHolds = Readonly<Record<UndoHolder, boolean>>;

const NO_HOLDS: UndoHolds = { pointer: false, focus: false };

/** What a data layers session holds: its state, who holds the Undo countdown and the catalogue it took in. */
export interface DataLayersSnapshot {
  /** Everything the layers hold: the choices, what loaded and what a tap found. */
  readonly state: SessionState;
  /** Who holds the countdown to the Undo offer's expiry. */
  readonly holds: UndoHolds;
  /** The catalogue state the choices in `state` match. */
  readonly catalogue: CatalogueState;
  /** True when the catalogue was not ready as the session began, so its first list was waited for. */
  readonly awaited: boolean;
  /** The layers the catalogue lists while it is ready, in order. */
  readonly definitions: readonly LayerDefinition[];
  /** `definitions` by id. */
  readonly byId: ReadonlyMap<string, LayerDefinition>;
}

/** What a {@link DataLayersSession} is made from. The catalogue and the source are fixed for its life. */
export interface DataLayersSessionInputs {
  /** The layer catalogue the session takes its layers from. */
  readonly catalogue: LayerCatalogue;
  /** Where layers load their features, tap answers and affected areas from. */
  readonly layerSource: LayerSource;
  /** Layers and control values from a permalink, taken in at the start. */
  readonly initial?: LayersUrlState;
  /** The clock, in epoch milliseconds. */
  readonly now: () => number;
  /** Says a change through the app-wide announcer, read when it speaks. */
  readonly announce: () => Announce;
  /** Whether the device is offline, read when a load fails. */
  readonly isOffline: () => boolean;
}

/** The actions on the layers; each is `DataLayers`' action of the same name. */
export interface DataLayersActions {
  /** Asks the catalogue to load again after a failed load or refresh. */
  readonly retryCatalogue: () => void;
  /** Turns a layer on or off. */
  readonly setEnabled: (id: string, enabled: boolean) => void;
  /** Turns several layers off as one change, offering Undo. */
  readonly turnOff: (
    ids: readonly string[],
    options?: { readonly group?: string },
  ) => void;
  /** Turns back on the layers of the last `turnOff`. */
  readonly undoTurnOff: () => void;
  /** Pauses the Undo countdown while `by` is on its status. */
  readonly holdUndo: (by: UndoHolder) => void;
  /** Ends `by`'s hold. */
  readonly releaseUndo: (by: UndoHolder) => void;
  /** Sets one of a layer's controls. */
  readonly setControl: (id: string, controlId: string, value: string) => void;
  /** Chooses how a layer's list is ordered. */
  readonly setSort: (id: string, sortId: string) => void;
  /** Loads a layer again after its load failed. */
  readonly retry: (id: string) => void;
  /**
   * Loads a layer again, asking for fresh data, because the page said its data
   * changed: a feed or query layer that is on asks its source again and keeps
   * what it shows until the answer comes, and a tile or vector tile layer is
   * counted in the state, for the map binding to have the adapter request its
   * tiles again. A layer that is off loads fresh when it is next turned on. An
   * id the catalogue does not hold is ignored.
   */
  readonly refresh: (id: string) => void;
  /** Records that a tile layer's tiles are slow. */
  readonly reportTilesSlow: (id: string, tiles: string) => void;
  /** Records that the map settled with none of a tile layer's tiles loaded. */
  readonly reportTilesUnavailable: (id: string, tiles: string) => void;
  /** Records that a vector tile layer's tiles are in another format. */
  readonly reportTilesWrongFormat: (id: string, tiles: string) => void;
  /** Records that a tile loaded for tiles that were reported. */
  readonly reportTilesRecovered: (id: string, tiles: string) => void;
  /** Opens a feature's card, or closes it with `null`. */
  readonly select: (
    layerId: string,
    featureId: string | null,
    options?: { readonly focus?: boolean; readonly keepChoices?: boolean },
  ) => void;
  /** Opens the card or the list of the features found together. */
  readonly choose: (
    hits: readonly { readonly layerId: string; readonly featureId: string }[],
    options?: { readonly focus?: boolean },
  ) => void;
  /** Asks the raster layers that answer a tap what is at a place. */
  readonly identifyAt: (
    target: IdentifyTarget,
    options?: { readonly focus?: boolean },
  ) => Promise<IdentifyResult | null>;
  /** Cancels the tap in flight, and says whether there was one. */
  readonly cancelIdentify: () => boolean;
  /** Closes the open card and returns to the list of choices. */
  readonly backToChoices: (options?: { readonly focus?: boolean }) => void;
  /** Tells layers what the map shows once it has settled. */
  readonly setView: (area: Bounds, zoom: number) => void;
  /** Marks the latest focus request as acted on. */
  readonly consumeFocus: () => void;
  /** Asks for the affected area of a loaded feature. */
  readonly showDetail: (layerId: string, featureId: string) => void;
  /** Closes the affected area and cancels its request. */
  readonly hideDetail: () => void;
}

/** The data layers as plain state: their state, every action on them and the effects that load, report and count down. */
export interface DataLayersSession extends DataLayersActions {
  /** The current snapshot; the same object until something it holds changes. */
  readonly getSnapshot: () => DataLayersSnapshot;
  /** Calls `listener` after each change to the snapshot. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** The clock the session uses, for relative times in cards and lists. */
  readonly now: () => number;
  /**
   * Starts the session's effects: it takes in the catalogue as it is now and
   * follows it, makes the loads the layers that are on ask for, and counts
   * down the Undo offer. Returns how to stop, which cancels every request and
   * the countdown. It can be called again after it stopped, and starts afresh.
   * One reader connects it: connecting again before it stopped follows twice.
   */
  readonly connect: () => () => void;
}

/** The text the effects compare to see whether what they react to changed. */
interface Seen {
  identifiable: string | null;
  limited: string | null;
  wanted: string | null;
  offer: SessionState["undo"];
  held: boolean | null;
}

/** What the effects have not yet looked at: each is compared with what it is now, so the first run reacts to everything. */
function unseen(): Seen {
  return {
    identifiable: null,
    limited: null,
    wanted: null,
    offer: null,
    held: null,
  };
}

/**
 * What differs between the reports that name the tiles a layer asks for: which
 * layers they apply to, whether the state already holds this report, how it
 * records it and what it says. The rest (the layer is on, its tiles are still
 * the ones reported) is the same for each, in `reportTiles`.
 */
interface TilesReport {
  /** Whether a layer of this definition can have this report. */
  readonly applies: (definition: LayerDefinition) => boolean;
  /** Whether `state` already holds a report that makes this one redundant. */
  readonly held: (state: SessionState, id: string, tiles: string) => boolean;
  /** The state with this report recorded for `tiles`. */
  readonly record: (
    previous: SessionState,
    id: string,
    tiles: string,
  ) => SessionState;
  /** What is said, from the layer and the values of its controls. */
  readonly message: (
    definition: LayerDefinition,
    controls: Parameters<typeof describeChosenTime>[1],
  ) => Parameters<Announce>[0];
  /** How it is said. */
  readonly options: AnnounceOptions;
}

const SLOW_REPORT: TilesReport = {
  applies: isRasterTileLayer,
  held: (state, id, tiles) =>
    state.tilesSlow[id] === tiles || state.tilesUnavailable[id] === tiles,
  record: (previous, id, tiles) => ({
    ...previous,
    tilesSlow: { ...previous.tilesSlow, [id]: tiles },
  }),
  message: ({ name }) => announceTilesSlow(textOrMessage(name)),
  options: { priority: "polite", keep: true },
};

const UNAVAILABLE_REPORT: TilesReport = {
  applies: isRasterTileLayer,
  held: (state, id, tiles) => state.tilesUnavailable[id] === tiles,
  record: (previous, id, tiles) => ({
    ...previous,
    tilesUnavailable: { ...previous.tilesUnavailable, [id]: tiles },
    tilesSlow: reportedTilesFor(previous.tilesSlow, id, null),
  }),
  message: (definition, controls) =>
    announceTilesUnavailable(
      textOrMessage(definition.name),
      describeChosenTime(definition, controls),
    ),
  options: { priority: "polite" },
};

const WRONG_FORMAT_REPORT: TilesReport = {
  applies: isVectorTileLayer,
  held: (state, id, tiles) => state.tilesWrongFormat[id] === tiles,
  record: (previous, id, tiles) => ({
    ...previous,
    tilesWrongFormat: { ...previous.tilesWrongFormat, [id]: tiles },
  }),
  message: ({ name }) => announceTilesWrongFormat(textOrMessage(name)),
  options: { priority: "polite" },
};

/**
 * The state of every data layer and the actions on it, driven entirely by the
 * definitions in the catalogue: nothing here names a layer. A list that
 * arrives is taken in as the state changes, before anyone is told, so no
 * reader sees a layer without its controls and choices. Nothing is requested
 * until a layer is on.
 *
 * @remarks The catalogue, the source and `initial` are read when the session
 *   is made; a catalogue that was not ready then is the only one that makes a
 *   note of a link layer it does not have or says its first list is empty.
 *   While connected, the effects run when a call or an answer that changed
 *   the state has finished: a feed layer is loaded when it is turned on, when
 *   a control changes and on retry, and the request for the previous URL is
 *   cancelled; a layer outside its zoom window is told once which way to zoom;
 *   a tap's request for a layer that is off or has other tiles is aborted; the
 *   Undo offer lets go after `UNDO_TIMEOUT_MS` unless it is held; a change to
 *   the catalogue is said once. A call that does several things (turning on a
 *   layer and saying so) finishes before the effects run. On the paths that
 *   answer later (a tap, a load, an affected area) the effects run as the
 *   answer settles, before the message that follows it, and no effect speaks
 *   for those changes today. Nothing here reads the DOM.
 */
export function createDataLayersSession(
  inputs: DataLayersSessionInputs,
): DataLayersSession {
  const { catalogue, layerSource, now } = inputs;
  const awaited = catalogue.getState().status !== "ready";
  let catalogueState = catalogue.getState();
  let definitions = readyLayers(catalogueState);
  let byId = byIdOf(definitions);
  let state = initialState(inputs.initial, catalogueState, awaited, now());
  let holds = NO_HOLDS;
  const store = createSessionStore<DataLayersSnapshot>(snapshot());

  let connected = false;
  /** How many calls are in progress: the effects wait until the outermost one finishes. */
  let depth = 0;
  /** The state changed since the effects last ran. */
  let changed = false;
  let running = false;
  let seen = unseen();
  let stopCountdown: (() => void) | null = null;
  let unsubscribe: (() => void) | null = null;
  let spokenNotice: CatalogueNotice | null = null;

  const say = (message: Parameters<Announce>[0], options?: AnnounceOptions) =>
    inputs.announce()(message, options);

  function snapshot(): DataLayersSnapshot {
    return {
      state,
      holds,
      catalogue: catalogueState,
      awaited,
      definitions,
      byId,
    };
  }

  function commit(next: SessionState): void {
    if (next === state) {
      return;
    }
    state = next;
    store.show(snapshot());
    changed = true;
    settle();
  }

  const update = (change: (state: SessionState) => SessionState): void =>
    commit(change(state));

  const loads = createLayerLoads({
    layerSource,
    update,
    now,
    isOffline: inputs.isOffline,
    announce: inputs.announce,
  });
  const detailRequest = createDetailRequest({
    layerSource,
    update,
    announce: inputs.announce,
  });
  const identifyTap = createIdentifyTap({
    layerSource,
    getState: () => state,
    update,
    definitions: () => definitions,
    now,
    announce: inputs.announce,
  });

  /** Runs `call`, and the effects once the outermost call has finished. */
  function batch<Result>(call: () => Result): Result {
    depth += 1;
    try {
      return call();
    } finally {
      depth -= 1;
      settle();
    }
  }

  /** Makes an action that runs as one call. */
  function action<Args extends unknown[], Result>(
    call: (...args: Args) => Result,
  ): (...args: Args) => Result {
    return (...args) => batch(() => call(...args));
  }

  function settle(): void {
    if (depth > 0 || running || !connected) {
      return;
    }
    running = true;
    try {
      while (changed) {
        changed = false;
        runEffects();
      }
    } finally {
      running = false;
    }
  }

  /** Takes in the catalogue's state if it is a new one. */
  function follow(): void {
    const next = catalogue.getState();
    if (next === catalogueState) {
      return;
    }
    catalogueState = next;
    definitions = readyLayers(next);
    byId = byIdOf(definitions);
    commit(applyCatalogue(state, next, awaited, now()));
  }

  /** Lets go of what is held outside the state for these layers: their open request for an affected area, and what they last said. */
  function forget(ids: ReadonlySet<string>): void {
    if (state.detail && ids.has(state.detail.layerId)) {
      detailRequest.abort();
    }
    loads.forget(ids);
  }

  function runEffects(): void {
    const identifiable = identifiableLayers({
      definitions,
      enabled: state.enabled,
      controls: state.controls,
      now: now(),
    })
      .map(({ definition, tiles }) => `${definition.id} ${tiles}`)
      .join("\n");
    if (identifiable !== seen.identifiable) {
      seen.identifiable = identifiable;
      identifyTap.abortStale();
    }

    const wanted = wantedLoads({
      enabled: state.enabled,
      definitions: byId,
      controls: state.controls,
      retries: state.retries,
      refreshes: state.refreshes,
      view: state.view,
      windows: loads.windows,
      now: now(),
    });
    loads.remember(wanted);

    const limited = state.enabled.flatMap((id): LimitedLayer[] => {
      const definition = byId.get(id);
      const limit = definition && viewZoomLimit(definition, state.view);
      return definition && limit ? [{ definition, limit }] : [];
    });
    const limitedKey = limited
      .map(({ definition, limit }) => `${definition.id} ${limit.kind}`)
      .join("\n");
    if (limitedKey !== seen.limited) {
      seen.limited = limitedKey;
      loads.reportZoomLimits(limited);
    }

    const wantedKey = wanted.map(({ id, key }) => `${id} ${key}`).join("\n");
    if (wantedKey !== seen.wanted) {
      seen.wanted = wantedKey;
      loads.sync(wanted);
    }

    countDown();
    sayNotice();
  }

  /** Lets the Undo offer go after `UNDO_TIMEOUT_MS`, counted from when it was made, and waits while it is held. */
  function countDown(): void {
    const offer = state.undo;
    const held = holds.pointer || holds.focus;
    if (offer === seen.offer && held === seen.held) {
      return;
    }
    seen.offer = offer;
    seen.held = held;
    stopCountdown?.();
    stopCountdown =
      offer && !held
        ? startUndoCountdown(offer, (expired) =>
            update((previous) => withoutOffer(previous, expired)),
          )
        : null;
  }

  /** Says a change to the catalogue once, and lets go of what the layers that went had in flight. */
  function sayNotice(): void {
    const { notice } = state;
    if (!notice || spokenNotice === notice) {
      return;
    }
    spokenNotice = notice;
    // The change already closed the affected area of a layer that went, so no
    // request for an area should stay open.
    if (state.detail === null) {
      detailRequest.abort();
    }
    forget(new Set(notice.gone));
    say(notice.message, { priority: notice.priority, keep: notice.keep });
  }

  function setHolds(next: UndoHolds): void {
    holds = next;
    store.show(snapshot());
    changed = true;
    settle();
  }

  const setEnabled = action((id: string, enabled: boolean): void => {
    const definition = byId.get(id);
    if (!definition || state.enabled.includes(id) === enabled) {
      return;
    }
    forget(new Set([id]));
    update((previous) => withEnabled(previous, id, enabled));
    if (enabled && !loadsFeatures(definition)) {
      say(announceLayerOn(textOrMessage(definition.name)), {
        priority: "polite",
        keep: true,
      });
    }
  });

  const turnOff = action(
    (ids: readonly string[], options: { readonly group?: string } = {}) => {
      const leaving = new Set(
        ids.filter((id) => byId.has(id) && state.enabled.includes(id)),
      );
      if (leaving.size === 0) {
        return;
      }
      forget(leaving);
      update((previous) =>
        withLayersOff(previous, leaving, options.group ?? null),
      );
      say(announceLayersTurnedOff(leaving.size), {
        priority: "polite",
        keep: true,
      });
    },
  );

  const undoTurnOff = action(() => {
    const { undo, enabled } = state;
    if (!undo) {
      return;
    }
    const returning = stillOff(undo, enabled, byId);
    forget(new Set(returning));
    update((previous) => withUndone(previous, undo, byId));
    if (returning.length > 0) {
      say(announceLayersTurnedBackOn(returning.length), {
        priority: "polite",
        keep: true,
      });
    }
  });

  const setControl = action(
    (id: string, controlId: string, value: string): void => {
      const definition = byId.get(id);
      if (!definition) {
        return;
      }
      update((previous) =>
        withControl(previous, definition, controlId, value, now()),
      );
    },
  );

  /** An action that records `report` for a layer that is on and still asks for `tiles`, and says so. */
  const reportTiles = (report: TilesReport) =>
    action((id: string, tiles: string): void => {
      const definition = byId.get(id);
      if (
        !definition ||
        !report.applies(definition) ||
        !state.enabled.includes(id) ||
        report.held(state, id, tiles)
      ) {
        return;
      }
      const controls = state.controls[id] ?? {};
      if (tilesOf(definition, controls, now()) !== tiles) {
        return;
      }
      update((previous) => report.record(previous, id, tiles));
      say(report.message(definition, controls), report.options);
    });

  const reportTilesSlow = reportTiles(SLOW_REPORT);
  const reportTilesUnavailable = reportTiles(UNAVAILABLE_REPORT);
  const reportTilesWrongFormat = reportTiles(WRONG_FORMAT_REPORT);

  const reportTilesRecovered = action((id: string, tiles: string): void => {
    const definition = byId.get(id);
    if (
      !definition ||
      (state.tilesUnavailable[id] !== tiles &&
        state.tilesSlow[id] !== tiles &&
        state.tilesWrongFormat[id] !== tiles)
    ) {
      return;
    }
    update((previous) => ({
      ...previous,
      tilesUnavailable: reportedTilesFor(previous.tilesUnavailable, id, null),
      tilesSlow: reportedTilesFor(previous.tilesSlow, id, null),
      tilesWrongFormat: reportedTilesFor(previous.tilesWrongFormat, id, null),
    }));
    say(announceTilesRecovered(textOrMessage(definition.name)), {
      priority: "polite",
      keep: true,
    });
  });

  const cancelIdentify = action(() => identifyTap.cancel());

  const select = action(
    (
      layerId: string,
      featureId: string | null,
      options: {
        readonly focus?: boolean;
        readonly keepChoices?: boolean;
      } = {},
    ): void => {
      // A card opened another way wins over a lookup still waiting: its late
      // answer must not replace the card or take focus from it.
      if (featureId !== null) {
        identifyTap.cancel();
      }
      update((previous) => {
        const snapshotOfFeature =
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
              : {
                  layerId,
                  featureId,
                  ...(snapshotOfFeature ? { snapshot: snapshotOfFeature } : {}),
                },
          choices:
            featureId !== null && options.keepChoices ? previous.choices : null,
          focusRequest: previous.focusRequest + (options.focus ? 1 : 0),
        };
      });
    },
  );

  const choose = action(
    (
      hits: readonly { readonly layerId: string; readonly featureId: string }[],
      options: { readonly focus?: boolean } = {},
    ): void => {
      const { results } = state;
      const seenHits = new Set<string>();
      const found = hits.filter((hit) => {
        const key = `${hit.layerId}\u0000${hit.featureId}`;
        if (
          seenHits.has(key) ||
          !results[hit.layerId]?.features.some(
            (item) => item.id === hit.featureId,
          )
        ) {
          return false;
        }
        seenHits.add(key);
        return true;
      });
      const [only] = found;
      if (!only) {
        return;
      }
      if (found.length === 1) {
        select(only.layerId, only.featureId, options);
        return;
      }
      identifyTap.cancel();
      update((previous) => withOpened(previous, found, options.focus === true));
      say(announceFeaturesFound(found.length), {
        priority: "polite",
        keep: true,
      });
    },
  );

  const backToChoices = action(
    (options: { readonly focus?: boolean } = {}): void => {
      update((previous) =>
        previous.choices
          ? {
              ...previous,
              selection: null,
              detail: null,
              focusRequest: previous.focusRequest + (options.focus ? 1 : 0),
            }
          : previous,
      );
    },
  );

  const setView = action((area: Bounds, zoom: number): void => {
    update((previous) => {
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
  });

  const showDetail = action((layerId: string, featureId: string): void => {
    const definition = byId.get(layerId);
    const feature = state.results[layerId]?.features.find(
      (item) => item.id === featureId,
    );
    if (definition && feature) {
      detailRequest.show(definition, feature);
    }
  });

  function stop(): void {
    connected = false;
    unsubscribe?.();
    unsubscribe = null;
    stopCountdown?.();
    stopCountdown = null;
    loads.dispose();
    identifyTap.dispose();
    detailRequest.abort();
    seen = unseen();
    changed = false;
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    now,
    connect() {
      connected = true;
      unsubscribe = catalogue.subscribe(() => batch(follow));
      batch(() => {
        follow();
        changed = true;
      });
      return stop;
    },
    retryCatalogue() {
      if (loadFailed(catalogue.getState())) {
        void catalogue.refresh();
      }
    },
    setEnabled,
    turnOff,
    undoTurnOff,
    holdUndo: action((by: UndoHolder) => setHolds({ ...holds, [by]: true })),
    releaseUndo: action((by: UndoHolder) =>
      setHolds({ ...holds, [by]: false }),
    ),
    setControl,
    setSort: action((id: string, sortId: string): void =>
      update((previous) => ({
        ...previous,
        sorts: { ...previous.sorts, [id]: sortId },
      })),
    ),
    retry: action((id: string): void =>
      update((previous) => ({
        ...previous,
        retries: {
          ...previous.retries,
          [id]: (previous.retries[id] ?? 0) + 1,
        },
      })),
    ),
    refresh: action((id: string): void => {
      if (!byId.has(id)) {
        return;
      }
      update((previous) => ({
        ...previous,
        refreshes: {
          ...previous.refreshes,
          [id]: (previous.refreshes[id] ?? 0) + 1,
        },
      }));
    }),
    reportTilesSlow,
    reportTilesUnavailable,
    reportTilesWrongFormat,
    reportTilesRecovered,
    select,
    choose,
    identifyAt: action(identifyTap.identifyAt),
    cancelIdentify,
    backToChoices,
    setView,
    consumeFocus: action((): void =>
      update((previous) =>
        previous.focusHandled === previous.focusRequest
          ? previous
          : { ...previous, focusHandled: previous.focusRequest },
      ),
    ),
    showDetail,
    hideDetail: action(detailRequest.hide),
  };
}

/** The definitions by id. */
function byIdOf(
  definitions: readonly LayerDefinition[],
): ReadonlyMap<string, LayerDefinition> {
  return new Map(definitions.map((definition) => [definition.id, definition]));
}
