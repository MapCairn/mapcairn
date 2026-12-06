// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type MapProjection,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import type { BasemapInputs } from "./basemapBinding";

/** The words that name each map shape, by key, so none is picked by an `if`. */
const SHAPE_KEYS = {
  flat: "settings.mapShape.flat",
  globe: "settings.mapShape.globe",
} as const satisfies Record<MapProjection, string>;

/**
 * The one short line that says what the map looks like now, such as "Bright,
 * Flat": the basemap shown (an id that names none on offer is the default) and
 * the map shape. It is the value of the Map style row, so the shape's word is on
 * the page, and in the row's name, without opening it.
 */
export function mapStyleSummary(
  messages: MessageCatalogue,
  {
    catalogue,
    value,
    projection,
  }: Pick<BasemapInputs, "catalogue" | "value" | "projection">,
): string {
  return messages.t("panels.mapStyle.summary", {
    basemap: resolveText(messages, catalogue.resolve(value).name),
    shape: messages.t(SHAPE_KEYS[projection], {}),
  });
}
