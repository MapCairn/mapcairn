// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FileSaver, FormatterRegistry } from "@mapcairn/core";
import type { PartBinding } from "../panels/SheetContent/partBinding";
import type { LayersSectionElement } from "./LayersSectionElement";
import type { RevealGeometry, RevealMap } from "./reveal";
import type { DataLayers } from "./useDataLayers";

/** What the Layers section is drawn from. */
export interface LayersInputs {
  /** The layers state the section lists and changes. */
  readonly layers: DataLayers;
  /** Whether the device says it is online. */
  readonly online: boolean;
  /** The formatters card and list templates may name. */
  readonly formatters: FormatterRegistry;
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: RevealGeometry;
  /**
   * Whether the section offers "Turn off all layers", the action for each
   * group and the Undo that follows.
   */
  readonly showTurnOffAll: boolean;
  /**
   * The line above the layers, in place of the catalogue's `layers.intro` ("Open
   * data from public providers. Nothing is requested until you turn a layer
   * on."), which is not true of every host (one behind a login serves its own
   * data). An empty string leaves the line out.
   */
  readonly intro?: string;
  /** The map "Show on map" and a tap move, or null where there is none. */
  readonly map: RevealMap | null;
  /** Whether the person prefers reduced motion. */
  readonly reducedMotion: boolean;
  /** Writes a layer's saved features to a file. */
  readonly saver: FileSaver;
  /**
   * Called after "Show on map" has centred a feature, so the host can make
   * room for the map: the section keeps the feature clear of the sheet at
   * `REVEAL_DETENT`, so the host should bring the sheet to that detent.
   */
  readonly onShowOnMap?: () => void;
}

/** Hands the Layers section its state and what it reaches the map and the page with. */
export function createLayersBinding(): PartBinding<
  LayersSectionElement,
  LayersInputs
> {
  return {
    draw(section, inputs, { headingId, messages, announce }) {
      section.headingId = headingId;
      section.layers = inputs.layers;
      section.messages = messages;
      section.online = inputs.online;
      section.formatters = inputs.formatters;
      section.geometry = inputs.geometry;
      section.showTurnOffAll = inputs.showTurnOffAll;
      section.intro = inputs.intro;
      section.map = inputs.map;
      section.reducedMotion = inputs.reducedMotion;
      section.announce = announce;
      section.saver = inputs.saver;
      section.onShowOnMap = inputs.onShowOnMap;
    },
  };
}
