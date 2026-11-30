// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { MAX_SAVED_FEATURES, type MessageCatalogue } from "@mapcairn/core";

/** What the save buttons of a layer say, in the active language. */
export interface SaveFeaturesContent {
  /** The group's name, read by a screen reader and not shown. */
  readonly group: string;
  /** What is saved and the most a file holds. */
  readonly note: string;
  /** The GeoJSON button's label. */
  readonly geojson: string;
  /** The CSV button's label. */
  readonly csv: string;
}

/**
 * Every word beside a layer's save buttons, looked up by key in the catalogue.
 *
 * @param messages The active catalogue.
 * @param name The layer's name in the active language.
 */
export function saveFeaturesContent(
  { t }: MessageCatalogue,
  name: string,
): SaveFeaturesContent {
  return {
    group: t("layers.save.group", { name }),
    note: t("layers.save.note", { max: MAX_SAVED_FEATURES }),
    geojson: t("layers.save.geojson", {}),
    csv: t("layers.save.csv", {}),
  };
}
