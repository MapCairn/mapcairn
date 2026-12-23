// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng } from "./geometry";
import type { DefinitionText } from "./messages";

/**
 * How the traveler moves, which decides the roads and the speed. More may be
 * added in a minor release, so a provider rejects a mode it does not offer
 * with `RoutingError` `unsupported`.
 */
export type TravelMode = "drive" | "walk" | "cycle";

/**
 * A line of `[longitude, latitude]` positions, as GeoJSON writes a
 * `LineString`. It uses plain arrays, so it passes straight to code typed
 * with the GeoJSON types, and the geometry helpers in core accept it.
 */
export interface RouteLineGeometry {
  /** Always `LineString`. */
  readonly type: "LineString";
  /** The line's `[longitude, latitude]` positions, in order. */
  readonly coordinates: number[][];
}

/**
 * One stretch of a route, between two consecutive stops.
 */
export interface RouteLeg {
  /** Always `Feature`, as GeoJSON writes it. */
  readonly type: "Feature";
  /** The line the leg follows. */
  readonly geometry: RouteLineGeometry;
  /** The leg's length and travel time. */
  readonly properties: {
    /** Length of this leg, in meters. */
    readonly distanceMeters: number;
    /** Time to travel this leg, in seconds. */
    readonly durationSeconds: number;
  };
}

/**
 * A request for a route through the stops, in order.
 */
export interface RouteRequest {
  /** At least two positions: where to start, any stops between, and where to end. */
  readonly stops: readonly LatLng[];
  /** How the traveler moves. */
  readonly mode: TravelMode;
  /** Cancels the request. It then rejects with an `aborted` error. */
  readonly signal?: AbortSignal;
}

/**
 * A route: one line feature for each leg, with totals.
 */
export interface RouteResult {
  /** One feature for each pair of consecutive stops, in order. */
  readonly features: readonly RouteLeg[];
  /** The whole route's length, in meters. */
  readonly distanceMeters: number;
  /** The whole route's travel time, in seconds. */
  readonly durationSeconds: number;
}

/**
 * The outline of an area, as GeoJSON writes a `Polygon` (a ring, then any
 * holes) or a `MultiPolygon`. It uses plain arrays, so it passes straight to
 * code typed with the GeoJSON types, and the geometry helpers in core accept it.
 */
export type AreaGeometry =
  | { readonly type: "Polygon"; readonly coordinates: number[][][] }
  | { readonly type: "MultiPolygon"; readonly coordinates: number[][][][] };

/**
 * One area that can be reached within a time.
 */
export interface ReachableAreaFeature {
  /** Always `Feature`, as GeoJSON writes it. */
  readonly type: "Feature";
  /** The outline of the area. */
  readonly geometry: AreaGeometry;
  /** What the feature says about itself. */
  readonly properties: {
    /** The travel time this area is reachable within, in minutes. */
    readonly minutes: number;
  };
}

/** A request for the area reachable from a place within a time. */
export interface ReachableAreaRequest {
  /** Where the travel starts. */
  readonly origin: LatLng;
  /** The travel time, in minutes. Greater than zero. */
  readonly minutes: number;
  /** How the traveler moves. */
  readonly mode: TravelMode;
  /** Cancels the request. It then rejects with an `aborted` error. */
  readonly signal?: AbortSignal;
}

/**
 * The areas reachable from an origin: usually one, and more when the network is split.
 */
export interface ReachableAreaResult {
  /** The areas reachable, usually one. */
  readonly features: readonly ReachableAreaFeature[];
}

/**
 * A credit a routing service asks for while a route or travel-time area it
 * found is shown, such as its data source, its own name or a link its usage
 * terms require.
 */
export interface RoutingCredit {
  /**
   * The words of the credit: a message key or a host text, read in the active
   * language, or a plain string shown as written. The same words as a basemap's
   * or a layer's credit are listed once.
   */
  readonly text: DefinitionText;
  /**
   * A link to the provider, its data or its terms: an `http` or `https`
   * address, `https` where the provider has one. With any other address the
   * words are shown with no link.
   */
  readonly href?: string;
}

/**
 * Finds routes and travel-time areas. Implementations reject with a
 * `RoutingError` (`network`, `invalid`, `no-route`, `rate-limited`,
 * `unsupported`, or `aborted` when the signal fires first). The ui treats
 * `aborted` as "ignore this result".
 *
 * MapCairn ships no provider. A host supplies one for the service it chooses,
 * and lists on its privacy page what the provider sends: the stops or the
 * origin, and the mode. A service's own usage limits belong to its
 * implementation, since every caller shares them. The service is optional:
 * a host that supplies none gets no routing, and the ui must cope.
 */
export interface RoutingProvider {
  /**
   * The credits the map lists while a route or area from this provider is
   * drawn. Read each time the credits are drawn. Leave it out when the host
   * lists them itself or the service asks for none. The interface
   * `<mapcairn-map>` draws reads it; an app that lays out its own
   * `Attribution` passes the credits there.
   */
  readonly credits?: readonly RoutingCredit[];
  /**
   * Finds the route through `stops` in order. Rejects with `invalid` for
   * fewer than two stops or a position that is not on the globe, `no-route`
   * when no route links the stops, and `unsupported` for a mode the provider
   * does not offer.
   */
  route(request: RouteRequest): Promise<RouteResult>;
  /**
   * Finds the area reachable from `origin` within `minutes`. Leave it out when
   * the service finds routes only: the interface then offers no travel-time
   * areas, and its presence says the provider can. Rejects with
   * `invalid` for a position that is not on the globe or minutes that are
   * not greater than zero, `no-route` when nothing is reachable, and
   * `unsupported` for a mode the provider does not offer.
   */
  reachableArea?(request: ReachableAreaRequest): Promise<ReachableAreaResult>;
}
