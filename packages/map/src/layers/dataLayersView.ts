// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ControlValues,
  type FieldValue,
  isFeedLayer,
  isQueryLayer,
  type LayerAttribution,
  type LayerDefinition,
  type LayerFeature,
  type LayersUrlState,
  loadsFeatures,
  parseTime,
} from "@mapcairn/core";
import type { Link } from "./catalogueReconcile";
import type { IdentifiedEntry } from "./identifyRun";
import type { LoadResult } from "./loadOutcome";
import { type QueryView, viewZoomLimit } from "./loadRequests";
import type {
  DataLayerState,
  SelectedFeature,
  TurnedOff,
} from "./useDataLayers";

/** What each tap found for a layer, by layer id (see {@link featuresFor}). */
export type IdentifiedByLayer = Readonly<Record<string, IdentifiedEntry>>;

/** The part of the hook's state that decides how each layer looks. */
export interface LayersViewState {
  /** The ids of the layers that are on. */
  readonly enabled: readonly string[];
  /** Every listed layer's control values. */
  readonly controls: Readonly<Record<string, ControlValues>>;
  /** The id of the sort each layer's list was given. */
  readonly sorts: Readonly<Record<string, string>>;
  /** What each layer loaded. */
  readonly results: Readonly<Record<string, LoadResult>>;
  /** What the map last showed, for zoom windows. */
  readonly view: QueryView | null;
  /** The tiles each tile layer found no imagery for, by layer id. */
  readonly tilesUnavailable: Readonly<Record<string, string>>;
  /** The tiles each tile layer is still waiting for its first of, by layer id. */
  readonly tilesSlow: Readonly<Record<string, string>>;
  /** The tiles each vector tile layer was found to have in another format, by layer id. */
  readonly tilesWrongFormat: Readonly<Record<string, string>>;
}

/** The feature an open card was last seen with, and which layer it belongs to. */
export interface OpenSelection {
  readonly layerId: string;
  readonly featureId: string;
  /** Keeps the card open when a query layer refreshes for another part of the map and no longer lists the feature. */
  readonly snapshot?: LayerFeature;
}

/** The layers a batch turned off, and the group whose action asked, if any. */
export interface UndoOffer {
  readonly ids: readonly string[];
  readonly group: string | null;
}

const OFF: LoadResult = { status: { kind: "off" }, features: [] };

/** A value to sort by: numbers and readable times as numbers, else text. */
function sortable(value: FieldValue | undefined): number | string | null {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string") {
    return parseTime(value) ?? value;
  }
  return null;
}

function compare(
  a: FieldValue | undefined,
  b: FieldValue | undefined,
  collator: Intl.Collator,
): number {
  const left = sortable(a);
  const right = sortable(b);
  if (left === null || right === null) {
    if (left === right) {
      return 0;
    }
    // A missing value sorts last.
    return left === null ? 1 : -1;
  }
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  return collator.compare(String(left), String(right));
}

/**
 * A feed layer's features in the order of its chosen sort (the first sort when
 * `sortId` names none), or `features` itself for a layer with no list sorts or
 * that is not a feed. A feature with no value for the sort field stays last
 * whichever way the list runs.
 */
export function sortFeatures(
  definition: LayerDefinition,
  features: readonly LayerFeature[],
  sortId: string,
  collator: Intl.Collator,
): readonly LayerFeature[] {
  if (!isFeedLayer(definition)) {
    return features;
  }
  const sorts = definition.list.sorts;
  const sort = sorts.find((item) => item.id === sortId) ?? sorts[0];
  if (!sort) {
    return features;
  }
  const direction = sort.direction === "desc" ? -1 : 1;
  return [...features].sort((a, b) => {
    const order = compare(a.fields[sort.field], b.fields[sort.field], collator);
    // Missing values stay last whichever way the list runs.
    const missing =
      a.fields[sort.field] == null || b.fields[sort.field] == null;
    return missing ? order : order * direction;
  });
}

/** The status of a tile layer that is on: a wrong format outranks unavailable, which outranks slow, which outranks nothing reported. */
function tileStatusKind(
  state: LayersViewState,
  id: string,
): "on" | "tiles-slow" | "tiles-unavailable" | "tiles-format" {
  if (state.tilesWrongFormat[id] !== undefined) {
    return "tiles-format";
  }
  if (state.tilesUnavailable[id] !== undefined) {
    return "tiles-unavailable";
  }
  return state.tilesSlow[id] === undefined ? "on" : "tiles-slow";
}

/**
 * Every layer as the ui shows it, in catalogue order: whether it is on, its
 * controls, what it is doing (a zoom window outranks what it loaded, a feed
 * with no answer yet is loading, a tile layer is on unless its tiles were
 * reported) and its features, also in list order.
 */
export function layerStates(
  definitions: readonly LayerDefinition[],
  state: LayersViewState,
  collator: Intl.Collator,
): DataLayerState[] {
  return definitions.map((definition): DataLayerState => {
    const id = definition.id;
    const enabled = state.enabled.includes(id);
    let result = OFF;
    const limit = enabled ? viewZoomLimit(definition, state.view) : null;
    if (limit) {
      result = { status: limit, features: [] };
    } else if (enabled) {
      result =
        state.results[id] ??
        (loadsFeatures(definition)
          ? { status: { kind: "loading" }, features: [] }
          : {
              status: { kind: tileStatusKind(state, id) },
              features: [],
            });
    }
    const sortId =
      state.sorts[id] ??
      (isFeedLayer(definition) ? (definition.list.sorts[0]?.id ?? "") : "");
    return {
      definition,
      enabled,
      controls: state.controls[id] ?? {},
      status: result.status,
      features: result.features,
      sortId,
      sorted: sortFeatures(definition, result.features, sortId, collator),
    };
  });
}

/** The features a layer has: those a tap found for it, else the `loaded` ones (a feed's or a query's). */
export function featuresFor(
  identified: IdentifiedByLayer,
  layerId: string,
  loaded: readonly LayerFeature[] | undefined,
): readonly LayerFeature[] | undefined {
  return identified[layerId]?.features ?? loaded;
}

/**
 * The open card's layer and feature, or null when there is none to show. A
 * query layer's card stays open from its snapshot when a refresh for another
 * part of the map no longer lists its feature; other layers close it, as they
 * reload.
 */
export function selectedOf(
  layers: readonly DataLayerState[],
  identified: IdentifiedByLayer,
  selection: OpenSelection | null,
): SelectedFeature | null {
  const layer = layers.find(
    (item) => item.definition.id === selection?.layerId,
  );
  const feature =
    featuresFor(identified, layer?.definition.id ?? "", layer?.features)?.find(
      (item) => item.id === selection?.featureId,
    ) ??
    (layer?.enabled && isQueryLayer(layer.definition)
      ? selection?.snapshot
      : undefined);
  return layer && feature ? { layer, feature } : null;
}

/**
 * The features found together that can still be shown, in the order they were
 * found, or null when there is no list or none of it can be shown.
 */
export function choicesOf(
  layers: readonly DataLayerState[],
  identified: IdentifiedByLayer,
  choices:
    | readonly { readonly layerId: string; readonly featureId: string }[]
    | null,
): readonly SelectedFeature[] | null {
  if (!choices) {
    return null;
  }
  const found = choices.flatMap((choice) => {
    const layer = layers.find((item) => item.definition.id === choice.layerId);
    const feature = featuresFor(
      identified,
      choice.layerId,
      layer?.features,
    )?.find((item) => item.id === choice.featureId);
    return layer && feature ? [{ layer, feature }] : [];
  });
  return found.length > 0 ? found : null;
}

/** The layers of an offer that Undo would turn on: still off, and still in the catalogue. */
export function stillOff(
  offer: UndoOffer,
  enabled: readonly string[],
  known: ReadonlyMap<string, LayerDefinition>,
): string[] {
  return offer.ids.filter((id) => known.has(id) && !enabled.includes(id));
}

/** The batch Undo would turn back on, or null when there is no offer or nothing of it is left to turn on. */
export function turnedOffOf(
  offer: UndoOffer | null,
  enabled: readonly string[],
  known: ReadonlyMap<string, LayerDefinition>,
): TurnedOff | null {
  const ids = offer ? stillOff(offer, enabled, known) : [];
  return offer && ids.length > 0
    ? { count: ids.length, ids, group: offer.group }
    : null;
}

/**
 * The layers part of the permalink: the layers that are on, then the link's
 * layers still waiting for a catalogue, each with its controls.
 */
export function urlValueOf(
  enabled: readonly string[],
  controls: Readonly<Record<string, ControlValues>>,
  link: Pick<Link, "waiting" | "controls">,
): LayersUrlState {
  const { waiting, controls: linked } = link;
  return {
    enabled: [...enabled, ...waiting],
    controls: Object.fromEntries([
      ...enabled.map((id) => [id, controls[id] ?? {}]),
      ...waiting.map((id) => [id, linked[id] ?? {}]),
    ]),
  };
}

/**
 * The credits of the layers that are on. Several layers can share a provider,
 * so a credit is listed once; a provider's notice that asks for the year gets
 * `year`.
 */
export function creditsOf(
  enabled: readonly string[],
  definitions: ReadonlyMap<string, LayerDefinition>,
  year: string,
): LayerAttribution[] {
  const byText = new Map<string, LayerAttribution>();
  for (const id of enabled) {
    for (const credit of definitions.get(id)?.attribution ?? []) {
      const text = credit.text.replaceAll("{year}", year);
      if (!byText.has(text)) {
        byText.set(text, { ...credit, text });
      }
    }
  }
  return [...byText.values()];
}
