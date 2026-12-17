// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  IdentifiableLayerDefinition,
  LayerDefinition,
} from "../layers/definition";
import type { RequestFailureKind } from "./errors";
import type { Bounds, LatLng } from "./geometry";

/**
 * A decoded field value. Anything else in a response is dropped.
 */
export type FieldValue = string | number | boolean | null;

/**
 * A longitude and latitude pair, in that order, as GeoJSON writes it.
 */
export type Position = readonly [number, number];

/**
 * The geometry of a decoded feature: the GeoJSON types a layer can draw.
 * Positions keep longitude first and drop any third value (depth is mapped
 * into a field instead).
 */
export type LayerGeometry =
  | { readonly type: "Point"; readonly coordinates: Position }
  | { readonly type: "LineString"; readonly coordinates: readonly Position[] }
  | {
      readonly type: "MultiLineString";
      readonly coordinates: readonly (readonly Position[])[];
    }
  | {
      readonly type: "Polygon";
      readonly coordinates: readonly (readonly Position[])[];
    }
  | {
      readonly type: "MultiPolygon";
      readonly coordinates: readonly (readonly (readonly Position[])[])[];
    };

/**
 * One decoded feature: an id, its geometry and the fields its definition maps.
 *
 * @remarks Ids are unique inside one load of one layer. An id is the same
 *   in every load, and in a `FeatureRef` kept across loads, when it is the
 *   provider's own `id` value (the string of what the definition's `id` field
 *   reads) and that value is unique in the provider's answers. An id the SDK
 *   makes is `~` followed by a digit: `~<position>` for a feature with no
 *   usable id, and `~<n>~<id>` for a feature that repeats an id kept earlier,
 *   in one answer or when two answers join across the antimeridian. A provider
 *   id that starts with `~` gains one more `~`, so `~~` marks the provider's
 *   own id, which is as stable as any other. An id the SDK makes is unique
 *   for one load but not stable from one load to the next. A provider id
 *   above 2^53 is only exact when the provider sends it as a string. When
 *   the same feature has different geometry in the two antimeridian answers,
 *   both are kept, the second under `~<n>~<id>`. `fields.id` holds the same
 *   string as `id`, escaped or renamed. A tap on a drawn feature reports the
 *   id the feature was loaded with, and an identify answer follows the same
 *   rules.
 */
export interface LayerFeature {
  /** Unique inside one load of one layer; see the remarks for which ids are stable. */
  readonly id: string;
  /** Where the feature is and what shape it has. */
  readonly geometry: LayerGeometry;
  /** The decoded values the layer's definition maps, by field name. */
  readonly fields: Readonly<Record<string, FieldValue>>;
}

/**
 * The value of each of a layer's controls, as strings, by control id.
 */
export type ControlValues = Readonly<Record<string, string>>;

/**
 * Where a tap landed, for a tile layer's `identify` request.
 */
export interface IdentifyTarget {
  /** The tapped place, with longitude wrapped to -180 up to 180. */
  readonly latlng: LatLng;
  /** The normalised zoom the map was at: the 256 px tile convention of the URL and the saved view. */
  readonly zoom: number;
}

/** What {@link LayerSource.load} needs. */
export interface LayerLoadRequest {
  /**
   * A feed, query or heatmap layer. Tile layers have nothing to load: a tile
   * layer's `identify` block is read when a tap asks (see
   * {@link LayerSource.identify}).
   */
  readonly definition: LayerDefinition;
  /**
   * The box of the map a query layer asks for (see `queryWindow`). Required
   * for a query layer and ignored for any other. A box across the
   * antimeridian has `east` past 180, and the source asks for each side of
   * the line (see `feedUrls`).
   */
  readonly area?: Bounds;
  /** Every control's value, already resolved (see `resolveControlValues`). */
  readonly controls: ControlValues;
  /** Today, as epoch milliseconds, for relative dates. */
  readonly now: number;
  /**
   * True when the map was asked to refresh this layer (`MapHandle.refreshLayer`):
   * the answer must reflect the provider as it is now, so a source that keeps
   * answers or shares requests in flight skips them for this one. A source
   * that keeps nothing may ignore it. Absent for every other load.
   *
   * @beta Added with the refresh of one layer, so a host's own source stays
   *   valid without it.
   */
  readonly fresh?: boolean;
  /** Cancels the request. It then rejects with an `aborted` error. */
  readonly signal?: AbortSignal;
}

/**
 * What {@link LayerSource.identify} needs.
 */
export interface LayerIdentifyRequest {
  /** A tile layer with an `identify` block. */
  readonly definition: IdentifiableLayerDefinition;
  /** Every control's value, already resolved (see `resolveControlValues`). */
  readonly controls: ControlValues;
  /** Today, as epoch milliseconds, for relative dates. */
  readonly now: number;
  /** Where the tap landed. */
  readonly at: IdentifyTarget;
  /** Cancels the request. It then rejects with an `aborted` error. */
  readonly signal?: AbortSignal;
}

/**
 * What {@link LayerSource.loadDetail} needs.
 */
export interface LayerDetailRequest {
  /** The layer whose detail is wanted. */
  readonly definition: LayerDefinition;
  /** The feature whose detail (such as an affected area) is wanted. */
  readonly feature: LayerFeature;
  /** Cancels the request. It then rejects with an `aborted` error. */
  readonly signal?: AbortSignal;
}

/**
 * What a source's `load` may resolve to besides the bare list of features: the
 * features, and whether the provider holds more than it sent.
 */
export interface LayerLoadResult {
  /** The features, as a bare list would give them. */
  readonly features: readonly LayerFeature[];
  /**
   * True when more exist than `features` holds, without the extra feature a
   * `{limit}` of `maxFeatures + 1` asks for, as when a server cuts its answer
   * at a limit it sets and says so. A query layer then says it shows only the
   * first features, as it does when the extra feature came back. Other layers
   * ignore it.
   */
  readonly truncated?: boolean;
}

/**
 * Reads what `load` resolved to as one shape: the features, and whether more
 * exist than were sent. A bare list is not truncated.
 */
export function readLoadResult(
  result: readonly LayerFeature[] | LayerLoadResult,
): { readonly features: readonly LayerFeature[]; readonly truncated: boolean } {
  if ("features" in result) {
    return { features: result.features, truncated: result.truncated === true };
  }
  return { features: result, truncated: false };
}

/**
 * Loads a feed layer's features, on request a feature's detail shapes, and
 * what a tile layer's service says is at a tap. One source serves every
 * definition: it reads the URL, the decoder and the filter from the
 * definition, so a new layer needs no new source.
 *
 * @remarks `load` and `loadDetail` reject only with a `LayerError`:
 *   `network` when no answer came, the kind `failureKindForStatus` gives for
 *   an error status (`unauthorised`, `rate-limited`, `server` or `invalid`),
 *   with that status, `invalid` when the response could not be decoded or is
 *   larger than the source's limit on the size of an answer, `empty` when it
 *   decoded to no features, and `aborted` when the signal fired first.
 *
 *   `identify` rejects only with a `LayerError` too, the same way, but never
 *   with `empty`: nothing found is the common answer, so it resolves to an
 *   empty list. `invalid` also covers a URL that cannot be built or is not
 *   `https` (see `identifyRequestUrl`). A source keeps nothing an `identify`
 *   was answered with: every tap asks again.
 *
 *   The size of an answer belongs to the source: one that reads from a network
 *   applies a limit of its own to every `load`, `loadDetail` and `identify`
 *   answer, stops reading at the limit and refuses a larger answer as
 *   `invalid`, so a provider cannot make the page hold an unbounded body.
 */
export interface LayerSource {
  /**
   * Loads a feed, query or heatmap layer's features: the list itself, or a
   * {@link LayerLoadResult} when the source can say that more exist.
   *
   * @remarks Both forms are permanent. A source that has nothing to add to
   *   the features resolves to the bare list, and every `1.x` release accepts
   *   it. `readLoadResult` reads either form for a caller of `load`.
   */
  load(
    request: LayerLoadRequest,
  ): Promise<readonly LayerFeature[] | LayerLoadResult>;
  /** Loads the detail shapes of one feature, such as an affected area. */
  loadDetail(request: LayerDetailRequest): Promise<readonly LayerFeature[]>;
  /** Asks a tile layer's service what is at a tapped place. It resolves to an empty list, not an error, when nothing is there. */
  identify(request: LayerIdentifyRequest): Promise<readonly LayerFeature[]>;
}

/**
 * What a page's layers function is given. More members may be added in a
 * minor release, so a function reads the members it needs by name.
 */
export interface LayersLoadContext {
  /**
   * Fires when the map that asked is destroyed. Pass it to `fetch` so a
   * request nobody waits for any more is cancelled.
   */
  readonly signal: AbortSignal;
}

/**
 * A function the page writes to supply its layers at runtime: the `layers`
 * option of the map element and of `mountMap`. A function that takes no
 * parameter is still a `LayersLoader`.
 */
export type LayersLoader = (
  context: LayersLoadContext,
) => Promise<readonly LayerDefinition[]>;

/**
 * Why a catalogue could not be loaded: the kind of the `ServiceError` its
 * loader threw, `network` for any other throw, or `invalid` when the payload
 * was not a list. More may be added in a minor release, so a reader treats a
 * failure it does not know as `network`.
 */
export type CatalogueFailure = RequestFailureKind;

/**
 * Where a refresh of a catalogue that already has a list has got to. A failed
 * refresh keeps the list it had.
 */
export type CatalogueRefresh = "idle" | "loading" | "failed";

/** A definition a catalogue left out, with what was wrong with it. */
export interface SkippedDefinition {
  /** The definition's own `id`, when it had a text one. */
  readonly id?: string;
  /** Every problem found, as `path: message` lines. */
  readonly problems: readonly string[];
}

/**
 * What a {@link LayerCatalogue} holds. `ready` with no layers is a catalogue
 * that is empty, which is not the same as one still `loading`.
 */
export type CatalogueState =
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly reason: CatalogueFailure }
  | {
      readonly status: "ready";
      readonly layers: readonly LayerDefinition[];
      /** Values the host supplied that were not valid definitions. */
      readonly skipped: readonly SkippedDefinition[];
      readonly refresh: CatalogueRefresh;
    };

/**
 * The layers that exist, as definitions, and what is known about getting
 * them. It is a store that `useSyncExternalStore` can read: `getState` is
 * also the server snapshot, so a catalogue must answer it with no
 * subscription and without a browser.
 *
 * @remarks `getState` returns the same object until the state changes, and a
 *   subscriber is told once for each change. `refresh` never rejects: a
 *   failure is the state. A static catalogue never changes, so it is ready
 *   from the first read, never calls a subscriber and refreshes to nothing.
 *   No method uses `this`, so a caller may pass `getState` and `subscribe`
 *   on without the catalogue.
 */
export interface LayerCatalogue {
  /** The catalogue's state now: loading, ready with its layers, or failed. It returns the same object until the state changes. */
  getState(): CatalogueState;
  /** Calls `listener` after each change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /**
   * Asks the catalogue to load again. Resolves when that attempt is over. The
   * state may change to `loading` before this returns or some time after, so a
   * caller must not read `getState()` straight after the call and expect it.
   */
  refresh(): Promise<void>;
}
