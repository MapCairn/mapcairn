// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  ControlValues,
  LayerDefinition,
  LayerFeature,
} from "@mapcairn/core";
import type { IdentifiedEntry } from "./identifyRun";
import type { LayerStatus } from "./layerStatus";
import type { LoadResult } from "./loadOutcome";
import type { QueryView } from "./loadRequests";

/** One layer as the ui shows it. */
export interface DataLayerState {
  /** The layer as the host defined it: its name, source, style, controls and legend. */
  readonly definition: LayerDefinition;
  /** Whether the person has turned the layer on. */
  readonly enabled: boolean;
  /** Every control's value, resolved against the definition. */
  readonly controls: ControlValues;
  /** What the layer is doing, such as loading, ready or failed (see `LayerStatus`). */
  readonly status: LayerStatus;
  /** The loaded features, in the order the provider sent them. */
  readonly features: readonly LayerFeature[];
  /** The id of the list's sort option. */
  readonly sortId: string;
  /** The features in list order. */
  readonly sorted: readonly LayerFeature[];
}

/** The feature whose card is open, with its layer. */
export interface SelectedFeature {
  /** The layer the feature belongs to, with its state. */
  readonly layer: DataLayerState;
  /** The loaded feature. */
  readonly feature: LayerFeature;
}

/** A feature's affected area, loaded on request. */
export interface DetailState {
  /** The layer the feature belongs to. */
  readonly layerId: string;
  /** The feature whose affected area this is. */
  readonly featureId: string;
  /** `loading` while the provider answers, `shown` once the shapes are there, `error` when the request failed. */
  readonly status: "loading" | "shown" | "error";
  /** The shapes to draw. Empty until `status` is `shown`. */
  readonly shapes: readonly LayerFeature[];
}

/** The batch of layers that was last turned off at once, which Undo would turn back on. */
export interface TurnedOff {
  /** How many layers Undo would turn back on: those of the batch that are still off and still in the catalogue. */
  readonly count: number;
  /** The ids Undo would turn back on, so the ui can find the group they belong to by its layers, whatever the language calls it. */
  readonly ids: readonly string[];
  /** The `group` the ui passed to `turnOff`, or null when the action covered every layer. */
  readonly group: string | null;
}

/** What each tap found for a layer, by layer id. */
export type IdentifiedByLayer = Readonly<Record<string, IdentifiedEntry>>;

/** A feature to open, by its layer and its id. */
export interface FeatureHit {
  readonly layerId: string;
  readonly featureId: string;
}

/** The feature whose card is open, and which layer it belongs to. */
export interface OpenSelection extends FeatureHit {
  /** Keeps the card open when a query layer refreshes for another part of the map and no longer lists the feature. */
  readonly snapshot?: LayerFeature;
}

/** The layers a batch turned off, and the group whose action asked, if any. */
export interface UndoOffer {
  readonly ids: readonly string[];
  /** The layers that were on before the batch, bottom first, so Undo restores their order. */
  readonly before: readonly string[];
  readonly group: string | null;
}

/** The part of the session's state that decides how each layer looks. */
export interface LayersViewState {
  /** The ids of the layers that are on. */
  readonly enabled: readonly string[];
  /** Every listed layer's control values. */
  readonly controls: Readonly<Record<string, ControlValues>>;
  /** The id of the sort each layer's list was given. */
  readonly sorts: Readonly<Record<string, string>>;
  /** What each layer loaded. */
  readonly results: Readonly<Record<string, LoadResult>>;
  /** What the map last showed, for zoom windows and query layers. */
  readonly view: QueryView | null;
  /** The tiles each tile layer found no imagery for, by layer id (see `reportTilesUnavailable`). */
  readonly tilesUnavailable: Readonly<Record<string, string>>;
  /** The tiles each tile layer is still waiting for its first of, by layer id (see `reportTilesSlow`). */
  readonly tilesSlow: Readonly<Record<string, string>>;
  /** The tiles each vector tile layer was found to have in another format, by layer id (see `reportTilesWrongFormat`). */
  readonly tilesWrongFormat: Readonly<Record<string, string>>;
}
