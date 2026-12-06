// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";

/** Every word of the bar: its landmark's name and the label of each button. */
export interface ToolBarContent {
  /** The landmark's name, which carries the map's label. */
  readonly landmarkName: string;
  /** The label of the button that opens the Layers panel. */
  readonly layers: string;
  readonly directions: string;
  readonly draw: string;
  readonly settings: string;
  /** The label of the button that opens the command palette. */
  readonly commands: string;
}

/** The bar's words from the catalogue, around the landmark's name. */
export function toolBarContent(
  { t }: MessageCatalogue,
  landmarkName: string,
): ToolBarContent {
  return {
    landmarkName,
    layers: t("chrome.bar.layers", {}),
    directions: t("chrome.bar.directions", {}),
    draw: t("chrome.bar.draw", {}),
    settings: t("chrome.bar.settings", {}),
    commands: t("chrome.bar.commands", {}),
  };
}
