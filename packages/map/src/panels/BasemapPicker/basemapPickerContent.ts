// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  DEFAULT_BASEMAP_BACKGROUND,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";

/** One tile of the picker: what it shows and what state it is in. */
export interface BasemapTileContent {
  /** The basemap's id, which the picker reports when the tile is chosen. */
  readonly id: string;
  /** The name in the active language. */
  readonly name: string;
  /** The preview image's address. None means the tile draws its swatch and requests no image. */
  readonly preview: string | undefined;
  /** The colour of the swatch drawn without a preview or when the preview fails. */
  readonly swatch: string;
  /** Whether this is the basemap that is shown. */
  readonly selected: boolean;
  /** Whether the basemap's provider is not working right now. */
  readonly unavailable: boolean;
}

/** What the basemap picker shows, in the active language. */
export interface BasemapPickerContent {
  /** The name of the radio group. */
  readonly groupLabel: string;
  /** The note inside the label of an unavailable basemap. */
  readonly unavailableNote: string;
  /** The label of the button that clears every unavailable mark. */
  readonly tryAgain: string;
  /** Whether the button is shown: while any basemap is marked, even one the catalogue does not hold. */
  readonly offerRetry: boolean;
  /** One tile for each basemap the catalogue offers, in its order. */
  readonly tiles: readonly BasemapTileContent[];
}

/**
 * Decides what the basemap picker says and shows: every word looked up by key
 * in the catalogue, the tile of each basemap on offer, and which one is shown.
 * An id that names no basemap on offer is shown as the catalogue's default. The
 * swatch of a basemap with none of its own is the light default's land colour,
 * which stays the same in both themes.
 */
export function basemapPickerContent(
  messages: MessageCatalogue,
  catalogue: BasemapCatalogue,
  value: string,
  unavailable: ReadonlySet<string>,
): BasemapPickerContent {
  const shownId = catalogue.resolve(value).id;
  return {
    groupLabel: messages.t("panels.basemap.groupLabel", {}),
    unavailableNote: messages.t("panels.basemap.unavailable", {}),
    tryAgain: messages.t("panels.basemap.tryAgain", {}),
    offerRetry: unavailable.size > 0,
    tiles: catalogue.basemaps.map((basemap) => ({
      id: basemap.id,
      name: resolveText(messages, basemap.name),
      preview: basemap.thumbnail,
      swatch: basemap.swatch ?? DEFAULT_BASEMAP_BACKGROUND,
      selected: basemap.id === shownId,
      unavailable: unavailable.has(basemap.id),
    })),
  };
}
