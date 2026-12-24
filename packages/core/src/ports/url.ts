// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ViewState } from "./geometry";

/** The data layers in a link: which are on, and their control values. */
export interface LayersUrlState {
  /**
   * Layer ids, in the order they are drawn: the first is at the bottom and
   * the last on top. A layer that is turned on goes to the top of its kind
   * (tile layers, then vector tile layers, then polygons and lines, then
   * heatmaps, then points), so nothing changes in a link until a layer is
   * moved. A link written by hand may stack them in any order.
   */
  readonly enabled: readonly string[];
  /** Control values by layer id, then control id. Untrusted until resolved. */
  readonly controls: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * How many distinct readable ids a link carried past the limit on layers
   * (the first ones are kept), so the interface can say they were left out.
   * Set only when an address is read and left out when it is zero. It is never
   * written to an address.
   */
  readonly dropped?: number;
}

/** The shareable parts of the app state. Every field is optional. */
export interface UrlStateValue {
  /** Where the map is. */
  readonly view?: ViewState;
  /** The id of the basemap shown. */
  readonly basemapId?: string;
  /** Which data layers are on, and their controls. */
  readonly layers?: LayersUrlState;
  /**
   * Drawn shapes in the compact link encoding (`encodeShapes`). Untrusted
   * until decoded. The app never writes it to the address bar: it is read
   * from a link someone shared, and written only into the link that
   * {@link UrlState.link} builds when the person chooses to share shapes.
   */
  readonly shapes?: string;
}

/**
 * Reads and writes the shareable state in the page address, using the hash
 * and `history.replaceState` only, so history is never spammed. Writes are
 * debounced inside the real adapter. Parsing and serializing live in core.
 */
export interface UrlState {
  /**
   * The shareable state the address holds now, or the last one written when
   * an adapter that delays its writes has not applied it yet. A part that is
   * missing or unreadable is left out.
   */
  read(): UrlStateValue;
  /** Replaces the shareable state in the address. It does not merge with what is there. */
  write(value: UrlStateValue): void;
  /**
   * The full address that would show `value`: this page's address with its
   * hash replaced by the one `value` makes. It changes nothing, so a link can
   * carry more than the address bar does.
   */
  link(value: UrlStateValue): string;
}
