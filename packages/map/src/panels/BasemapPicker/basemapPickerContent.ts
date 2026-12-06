// SPDX-License-Identifier: Apache-2.0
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

/** The Map shape field: the choices of the flat and globe switch, in the active language. */
export interface MapShapeField {
  /** The name of the radio group, which is also its visible label. */
  readonly label: string;
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

/** What the basemap picker shows, in the active language. */
export interface BasemapPickerContent {
  /** The name of the Map style row, which is the summary's label. */
  readonly title: string;
  /** The name of the basemap shown, at the end of the summary: what the map looks like now. */
  readonly summary: string;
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
  /** The Map shape field that follows the tiles. */
  readonly shape: MapShapeField;
}

/**
 * Decides what the basemap picker says and shows: every word looked up by key
 * in the catalogue, the tile of each basemap on offer, which one is shown and
 * the choices of the Map shape field that follows them.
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
  const shown = catalogue.resolve(value);
  const shownId = shown.id;
  return {
    title: messages.t("panels.mapStyle.title", {}),
    summary: resolveText(messages, shown.name),
    groupLabel: messages.t("panels.basemap.groupLabel", {}),
    unavailableNote: messages.t("panels.basemap.unavailable", {}),
    tryAgain: messages.t("panels.basemap.tryAgain", {}),
    offerRetry: unavailable.size > 0,
    shape: {
      label: messages.t("settings.mapShape.label", {}),
      options: [
        { value: "flat", label: messages.t("settings.mapShape.flat", {}) },
        { value: "globe", label: messages.t("settings.mapShape.globe", {}) },
      ],
    },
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
