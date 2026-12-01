// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";

/** Every word of the end stack. */
export interface EndStackContent {
  /** The landmark's name, which carries the map's label. */
  readonly landmarkName: string;
  /** The compass button's name. */
  readonly resetBearing: string;
  /** The name of the group of controls. */
  readonly controls: string;
  readonly mapOptions: string;
  readonly measure: string;
  readonly directions: string;
  readonly draw: string;
  readonly locate: string;
  readonly settings: string;
  /** The name of the group of zoom buttons. */
  readonly zoomControls: string;
  readonly zoomIn: string;
  readonly zoomOut: string;
}

/** The end stack's words from the catalogue, around the landmark's name. */
export function endStackContent(
  { t }: MessageCatalogue,
  landmarkName: string,
): EndStackContent {
  return {
    landmarkName,
    resetBearing: t("chrome.endStack.resetBearing", {}),
    controls: t("chrome.endStack.controls", {}),
    mapOptions: t("chrome.endStack.mapOptions", {}),
    measure: t("chrome.endStack.measure", {}),
    directions: t("chrome.endStack.directions", {}),
    draw: t("chrome.endStack.draw", {}),
    locate: t("chrome.endStack.locate", {}),
    settings: t("chrome.endStack.settings", {}),
    zoomControls: t("chrome.endStack.zoomControls", {}),
    zoomIn: t("chrome.endStack.zoomIn", {}),
    zoomOut: t("chrome.endStack.zoomOut", {}),
  };
}
