// SPDX-License-Identifier: Apache-2.0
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
  readonly measure: string;
  readonly locate: string;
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
    measure: t("chrome.endStack.measure", {}),
    locate: t("chrome.endStack.locate", {}),
    zoomControls: t("chrome.endStack.zoomControls", {}),
    zoomIn: t("chrome.endStack.zoomIn", {}),
    zoomOut: t("chrome.endStack.zoomOut", {}),
  };
}
