// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  AttributionEntry,
  Bounds,
  IdentifyTarget,
  LayersUrlState,
} from "@mapcairn/core";
import type { CatalogueView } from "./catalogueView";
import type { IdentifyResult } from "./identifyTap";
import type { MoveDirection } from "./layerStack";
import type { LayerStatus } from "./layerStatus";
import type {
  DataLayerState,
  DetailState,
  SelectedFeature,
  TurnedOff,
} from "./layerTypes";

export { IDENTIFY_TIMEOUT_MS, MAX_IDENTIFY_LAYERS } from "./identifyRun";
export type {
  CatalogueView,
  DataLayerState,
  DetailState,
  IdentifyResult,
  LayerStatus,
  MoveDirection,
  SelectedFeature,
  TurnedOff,
};

/**
 * The state of every data layer and the actions on them, as
 * `createDataLayersReader` reads it from a `DataLayersSession`. Nothing is
 * requested until a layer is turned on, and nothing here names a layer: every
 * layer comes from a definition in the catalogue.
 */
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
  readonly credits: readonly AttributionEntry[];
  /** The clock the session uses, for relative times in cards and lists. */
  readonly now: () => number;
  /** Turns a layer on or off. An unknown id, or a layer already in that state, is ignored. Turning a layer off closes its open card and list of choices, and any change lets go of the Undo offer. */
  setEnabled(id: string, enabled: boolean): void;
  /**
   * Turns several layers off as one change: one state update, so one redraw
   * and one address update, and one announcement ("3 layers turned off. Undo available"). Ids
   * that are not on, or not known, are ignored, and nothing happens when none
   * is on. Each layer's open card, list of choices and affected area
   * close as they do for a single layer. It offers {@link DataLayers.turnedOff}
   * until Undo is used, a layer is switched by hand or another batch is
   * turned off, replacing any earlier offer. `group` says
   * which group's action asked, so the ui can tell a group's action from the
   * one for every layer; it is not words, and the ui finds the group to show
   * the Undo beside by {@link TurnedOff.ids}.
   */
  turnOff(ids: readonly string[], options?: { readonly group?: string }): void;
  /** The batch Undo would turn back on, or null when none is on offer (none yet, used, replaced, a layer switched by hand, or every layer of it already on again or gone from the catalogue). */
  readonly turnedOff: TurnedOff | null;
  /**
   * Turns back on the layers of the last {@link DataLayers.turnOff}, in one
   * change and one announcement. A layer's control values stay while it is
   * off, so they come back as they are. A layer that is on again, or no
   * longer in the catalogue, is skipped; the rest of what the person changed
   * meanwhile is left as it is. Does nothing when no offer is open.
   */
  undoTurnOff(): void;
  /**
   * The layers that are on, from the top of the map down: the order the
   * "Order on the map" list shows and the key follows. It is the stack of the
   * link read the other way round, so it lists no layer that is off or still
   * waiting for the catalogue.
   */
  readonly order: readonly DataLayerState[];
  /**
   * Moves a layer that is on one place towards the top of the map (`up`) or
   * the bottom (`down`), in one state update, so one redraw and one address
   * update, and says where it went, politely and kept: "Imagery moved to 2 of
   * 3." A layer that is off, one the catalogue does not hold and one already at
   * that end are ignored, and say nothing. Any move lets go of the Undo offer,
   * as turning a layer on or off by hand does.
   */
  moveLayer(id: string, direction: MoveDirection): void;
  /** Sets one of a layer's controls (a date, a range, a choice) to a value, resolved against the definition. The value is kept while the layer is off. */
  setControl(id: string, controlId: string, value: string): void;
  /** Chooses how a layer's list is ordered, by the id of one of the sort options in its definition. */
  setSort(id: string, sortId: string): void;
  /** Loads a layer again after its load failed. It has no effect on a layer that loaded. */
  retry(id: string): void;
  /**
   * Records that a tile layer has had tiles asked for and none has loaded for
   * a long while, which the map binding calls from the adapter's report. `tiles`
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
   * which the map binding calls from the adapter's report. `tiles` is the
   * template those tiles came from: a report for anything but the layer's
   * current tiles, or for a layer that is off, is ignored. The layer then
   * says so and announces it once, until its tiles change, it is turned off, or
   * a tile loads later (see {@link DataLayers.reportTilesRecovered}). It
   * replaces the status of a layer reported slow for the same tiles.
   */
  reportTilesUnavailable(id: string, tiles: string): void;
  /**
   * Records that the engine could not read the tiles of a vector tile layer in
   * the encoding its source declares, which the map binding calls from the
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
   * the map binding calls from the adapter's report. The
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
