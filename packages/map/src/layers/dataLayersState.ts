// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type CatalogueState,
  type ControlValues,
  isQueryLayer,
  isRasterTileLayer,
  isVectorTileLayer,
  type LayerDefinition,
  type LayersUrlState,
  resolveControlValues,
  tileUrl,
} from "@mapcairn/core";
import { type CatalogueMessage, catalogueNotice } from "./catalogueNotice";
import { type Link, type Reconciled, reconcile } from "./catalogueReconcile";
import { stillOff } from "./dataLayersView";
import type { IdentifiedEntry } from "./identifyRun";
import { insertAtTopOfBand } from "./layerStack";
import type {
  DetailState,
  FeatureHit,
  IdentifiedByLayer,
  LayersViewState,
  OpenSelection,
  UndoOffer,
} from "./layerTypes";
import type { WantedLoad } from "./loadRequests";

/** A change to the catalogue that is to be said aloud, and the layers that went with it. */
export interface CatalogueNotice extends CatalogueMessage {
  /** The ids of the enabled layers that went. */
  readonly gone: readonly string[];
}

/** Everything the data layers hold: the choices, what loaded and what a tap found. Plain data; the functions below make each next state. */
export interface SessionState extends LayersViewState {
  /** The link's layers that no list has answered for yet. */
  readonly link: Link;
  /** The list the choices were last reconciled with. */
  readonly known: readonly LayerDefinition[];
  /** The catalogue state last reconciled, so each change is applied once. */
  readonly reconciled: CatalogueState | null;
  /** What the last change to the catalogue asks to be said and forgotten once it is committed. */
  readonly notice: CatalogueNotice | null;
  readonly retries: Readonly<Record<string, number>>;
  /** How many times the page has refreshed each layer (`DataLayersActions.refresh`). */
  readonly refreshes: Readonly<Record<string, number>>;
  /**
   * What each tile layer found at the last tap that answered for it. It sits
   * apart from `results`, which feeds the list and the drawing, because these
   * features are neither listed nor drawn and their ids are not stable.
   */
  readonly identified: IdentifiedByLayer;
  /** A tap is waiting for the layers it asked. */
  readonly identifying: boolean;
  /**
   * The open card's feature. Its snapshot keeps the card open when a query
   * layer refreshes for another part of the map and no longer lists it.
   */
  readonly selection: OpenSelection | null;
  readonly choices: readonly FeatureHit[] | null;
  readonly focusRequest: number;
  /** The `focusRequest` that has been acted on. */
  readonly focusHandled: number;
  readonly detail: DetailState | null;
  /** The last batch turned off at once, for Undo. */
  readonly undo: UndoOffer | null;
}

/**
 * The offer without the layers a refresh removed from the catalogue, so a
 * layer that is listed again later is not one Undo would turn on. Null when
 * nothing is left.
 */
function withoutRemoved(
  offer: UndoOffer | null,
  removed: readonly string[],
): UndoOffer | null {
  if (!offer || removed.length === 0) {
    return offer;
  }
  const ids = offer.ids.filter((id) => !removed.includes(id));
  return ids.length > 0 ? { ...offer, ids } : null;
}

/**
 * The state at mount: the link's layers wait, and are resolved at once when
 * the catalogue is ready already (a static one), as they are when a list
 * arrives later. `awaited` says the catalogue was not ready at mount, so its
 * list arrives later: only then is a link layer the list lacks said aloud, and
 * an empty list, because a host whose layers are there from the start has no
 * list to wait for.
 */
export function initialState(
  initial: LayersUrlState | undefined,
  catalogue: CatalogueState,
  awaited: boolean,
  now: number,
): SessionState {
  return applyCatalogue(
    {
      enabled: [],
      controls: {},
      link: {
        waiting: initial?.enabled ?? [],
        controls: initial?.controls ?? {},
        dropped: initial?.dropped,
      },
      known: [],
      reconciled: null,
      notice: null,
      sorts: {},
      results: {},
      retries: {},
      refreshes: {},
      tilesUnavailable: {},
      tilesSlow: {},
      tilesWrongFormat: {},
      identified: {},
      identifying: false,
      selection: null,
      choices: null,
      view: null,
      focusRequest: 0,
      focusHandled: 0,
      detail: null,
      undo: null,
    },
    catalogue,
    awaited,
    now,
  );
}

/** The record without these layers' entries. */
function without<T>(
  record: Readonly<Record<string, T>>,
  ids: ReadonlySet<string>,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).filter(([id]) => !ids.has(id)),
  );
}

/** The state with the open card, the entries in a list of choices and the affected area of these layers closed. */
function withoutOpenIn(
  state: SessionState,
  ids: ReadonlySet<string>,
): SessionState {
  const choices = state.choices?.filter((choice) => !ids.has(choice.layerId));
  return {
    ...state,
    selection:
      state.selection && ids.has(state.selection.layerId)
        ? null
        : state.selection,
    choices: choices && choices.length > 0 ? choices : null,
    detail: state.detail && ids.has(state.detail.layerId) ? null : state.detail,
  };
}

/**
 * The state with what belongs to these layers cleared, for layers that are
 * turning on or off: what they loaded, what a tap found, tiles known to have
 * failed, their open card, their entries in a list of choices and their
 * affected area.
 */
function withoutTraces(
  state: SessionState,
  ids: ReadonlySet<string>,
): SessionState {
  return {
    ...withoutOpenIn(state, ids),
    results: without(state.results, ids),
    identified: without(state.identified, ids),
    tilesUnavailable: without(state.tilesUnavailable, ids),
    tilesSlow: without(state.tilesSlow, ids),
    tilesWrongFormat: without(state.tilesWrongFormat, ids),
  };
}

/**
 * The state with this layer turned on or off, its traces cleared. A layer that
 * is turned on goes to the top of its band (`insertAtTopOfBand`), so the layers
 * already on look as they did.
 */
export function withEnabled(
  state: SessionState,
  definition: LayerDefinition,
  enabled: boolean,
  known: ReadonlyMap<string, LayerDefinition>,
): SessionState {
  const { id } = definition;
  return {
    ...withoutTraces(state, new Set([id])),
    enabled: enabled
      ? insertAtTopOfBand(state.enabled, definition, known)
      : state.enabled.filter((item) => item !== id),
    undo: null,
  };
}

/** The state with these layers turned off at once, and the offer to undo it made for them (`group` is the layer group they were turned off from, if any). */
export function withLayersOff(
  state: SessionState,
  leaving: ReadonlySet<string>,
  group: string | null,
): SessionState {
  return {
    ...withoutTraces(state, leaving),
    enabled: state.enabled.filter((id) => !leaving.has(id)),
    undo: { ids: [...leaving], before: state.enabled, group },
  };
}

/**
 * The state with the layers of an offer turned on again, those of them that
 * are still in the catalogue and still off, and the offer let go. They return
 * to the places they had in the stack before they were turned off, and a layer
 * that came since goes on top. Asking again adds nothing twice.
 */
export function withUndone(
  state: SessionState,
  offer: UndoOffer,
  definitions: ReadonlyMap<string, LayerDefinition>,
): SessionState {
  const returning = new Set(stillOff(offer, state.enabled, definitions));
  const present = new Set(state.enabled);
  return {
    ...state,
    enabled: [
      ...offer.before.filter((id) => returning.has(id) || present.has(id)),
      ...state.enabled.filter((id) => !offer.before.includes(id)),
    ],
    undo: null,
  };
}

/**
 * The state with these features open: one opens its card, several open the
 * list to choose from. `focus` asks for the card or list to take focus.
 */
export function withOpened(
  state: SessionState,
  hits: readonly FeatureHit[],
  focus: boolean,
): SessionState {
  const [only] = hits;
  return {
    ...state,
    selection: hits.length === 1 && only ? { ...only } : null,
    choices: hits.length > 1 ? hits : null,
    focusRequest: state.focusRequest + (focus ? 1 : 0),
  };
}

/**
 * The state once a tap settled: the layers that answered keep what they
 * found, replacing what an earlier tap found, and what was found opens. When
 * nothing was found the card that is open stays, unless it points into a
 * layer that answered, whose features it was a feature of before.
 */
export function withIdentified(
  state: SessionState,
  entries: Readonly<Record<string, IdentifiedEntry>>,
  hits: readonly FeatureHit[],
  focus: boolean,
): SessionState {
  const settled = {
    ...state,
    identified: { ...state.identified, ...entries },
    identifying: false,
  };
  return hits.length === 0
    ? withoutOpenIn(settled, new Set(Object.keys(entries)))
    : withOpened(settled, hits, focus);
}

/**
 * The state without what a tap found for a layer, once the tiles it asked
 * about are not the ones it shows now: the answer describes other imagery.
 * `tiles` is the URL the layer shows now, or null for a layer without tiles.
 */
function withoutStaleIdentified(
  state: SessionState,
  id: string,
  tiles: string | null,
): SessionState {
  const entry = state.identified[id];
  return entry === undefined || entry.tiles === tiles
    ? state
    : {
        ...withoutOpenIn(state, new Set([id])),
        identified: without(state.identified, new Set([id])),
      };
}

/**
 * Takes a ready list in, when it is a new one or a link layer is waiting for
 * it: the choices `reconcile` works out, the layers that went cleared as
 * turning them off clears them, and the list remembered as the one the
 * choices match. Anything else (the list already taken in, a loading or
 * failed catalogue) changes no choice, and has no result.
 */
function takeIn(
  state: SessionState,
  catalogue: CatalogueState,
  now: number,
): { readonly taken: SessionState; readonly result: Reconciled | null } {
  if (
    catalogue.status !== "ready" ||
    (catalogue.layers === state.known && state.link.waiting.length === 0)
  ) {
    return { taken: state, result: null };
  }
  const result = reconcile({
    chosen: { enabled: state.enabled, controls: state.controls },
    link: state.link,
    known: state.known,
    next: catalogue.layers,
    now,
  });
  const gone = result.switchedOff.map(({ id }) => id);
  return {
    taken: {
      ...(gone.length > 0 ? withoutTraces(state, new Set(gone)) : state),
      ...result.chosen,
      link: result.link,
      known: catalogue.layers,
      undo: withoutRemoved(state.undo, result.removed),
    },
    result,
  };
}

/**
 * The state once it has taken in a catalogue state. Only a ready list changes
 * the choices (see `takeIn`): while the catalogue loads or has failed the
 * link's layers keep waiting. A list that is the one already taken in changes
 * no choice, though its skipped count or refresh state may. Whatever the state
 * says aloud is kept as a notice for whoever says it (see `catalogueNotice`),
 * so every transition is said once.
 */
export function applyCatalogue(
  state: SessionState,
  catalogue: CatalogueState,
  awaited: boolean,
  now: number,
): SessionState {
  const { taken, result } = takeIn(state, catalogue, now);
  const message = catalogueNotice({
    previous: state.reconciled,
    next: catalogue,
    linkWaiting: state.link.waiting.length,
    awaited,
    change: result,
  });
  return {
    ...taken,
    reconciled: catalogue,
    notice: message
      ? { ...message, gone: result?.switchedOff.map(({ id }) => id) ?? [] }
      : taken.notice,
  };
}

/**
 * The state with a layer loading. A query layer keeps what it draws while the
 * next window loads, and so does any layer the page refreshed (`refreshing`),
 * so the map does not empty while it waits; a feed otherwise clears its
 * features.
 */
export function withLoading(
  state: SessionState,
  load: WantedLoad,
  refreshing: boolean,
): SessionState {
  const { id, definition } = load;
  const kept =
    isQueryLayer(definition) || refreshing
      ? (state.results[id]?.features ?? [])
      : [];
  return {
    ...state,
    results: {
      ...state.results,
      [id]: { status: { kind: "loading" }, features: kept },
    },
  };
}

/** The tiles a raster or vector tile layer asks for with these controls, or null for any other layer. */
export function tilesOf(
  definition: LayerDefinition,
  controls: ControlValues,
  now: number,
): string | null {
  return isRasterTileLayer(definition) || isVectorTileLayer(definition)
    ? tileUrl(definition, controls, now)
    : null;
}

/**
 * What is known of reported tiles (slow or unavailable) once the layer asks for
 * `tiles`: nothing, if they are not the ones that were reported.
 */
export function reportedTilesFor(
  reported: SessionState["tilesUnavailable"],
  id: string,
  tiles: string | null,
): SessionState["tilesUnavailable"] {
  if (reported[id] === undefined || reported[id] === tiles) {
    return reported;
  }
  const rest = { ...reported };
  delete rest[id];
  return rest;
}

/**
 * The state with one control of a layer set: the value is resolved against
 * the layer's definition, a report about tiles it no longer asks for is
 * forgotten, and so is what a tap found for imagery it no longer shows.
 */
export function withControl(
  state: SessionState,
  definition: LayerDefinition,
  controlId: string,
  value: string,
  now: number,
): SessionState {
  const { id } = definition;
  const controls = resolveControlValues(
    definition,
    { ...state.controls[id], [controlId]: value },
    now,
  );
  const tiles = tilesOf(definition, controls, now);
  return withoutStaleIdentified(
    {
      ...state,
      controls: { ...state.controls, [id]: controls },
      tilesUnavailable: reportedTilesFor(state.tilesUnavailable, id, tiles),
      tilesSlow: reportedTilesFor(state.tilesSlow, id, tiles),
      tilesWrongFormat: reportedTilesFor(state.tilesWrongFormat, id, tiles),
    },
    id,
    tiles,
  );
}
