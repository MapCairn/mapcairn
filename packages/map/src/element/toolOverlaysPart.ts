// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import type {
  OverlayScene,
  OverlaysElement,
} from "../host/overlays/OverlaysElement";
import { layer } from "../host/overlays/overlays.css";
import type { LeafPart } from "../lit/leafPart";

/** The map overlays as a part: the overlays element, handed the scene it draws. */
export const toolOverlaysPart: LeafPart<OverlaysElement, OverlayScene> = {
  element: "overlays",
  className: layer,
  configure(overlays, scene) {
    overlays.scene = scene;
  },
};
