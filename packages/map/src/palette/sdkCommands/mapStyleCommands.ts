// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceBasemap,
  type BasemapCatalogue,
  type MessageCatalogue,
  type PaletteCommand,
  resolveText,
} from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion";
import { MAP_STYLE_GROUP } from "./sdkGroups";

/** What the map style commands read and call. */
export interface MapStyleCommandInputs {
  /** The basemaps the map offers. */
  readonly basemaps: BasemapCatalogue;
  /** The id of the basemap the picker shows as chosen. */
  readonly chosenId: () => string;
  /** Chooses a basemap, as a tile of the picker does. */
  readonly choose: (id: string) => void;
  /** Says a message, as the picker says the basemap chosen. */
  readonly announce: Announce;
  /** The catalogue in use, for the name the announcement gives. */
  readonly messages: () => MessageCatalogue;
}

/**
 * One command for each basemap, named by the basemap's own name. Running it
 * chooses the basemap and says so, as the picker does (a basemap already shown is chosen again
 * without a word); `detail` marks the one
 * shown.
 */
export function mapStyleCommands({
  basemaps,
  chosenId,
  choose,
  announce,
  messages,
}: MapStyleCommandInputs): readonly PaletteCommand[] {
  const shown = basemaps.resolve(chosenId()).id;
  return basemaps.basemaps.map((basemap) => ({
    id: `mapcairn.basemap.${basemap.id}`,
    title: basemap.name,
    group: MAP_STYLE_GROUP,
    ...(basemap.id === shown ? { detail: "palette.detail.current" } : {}),
    run: () => {
      if (basemaps.resolve(chosenId()).id !== basemap.id) {
        announce(announceBasemap(resolveText(messages(), basemap.name)));
      }
      choose(basemap.id);
    },
  }));
}
