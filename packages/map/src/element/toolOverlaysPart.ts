// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { OverlayScene } from "../host/overlays/OverlaysElement";
import { layer } from "../host/overlays/overlays.css";
import type { LeafPart } from "../lit/leafPart";

/** The map overlays as a part: the overlays element, handed the scene it draws. */
export const toolOverlaysPart: LeafPart<"overlays", OverlayScene> = {
  element: "overlays",
  className: layer,
  configure(overlays, scene) {
    overlays.scene = scene;
  },
};
