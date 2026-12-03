// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./Attribution.css";
import type { AttributionProps } from "./attributionProps";

/** The map credits as a part: the credits element, set from {@link AttributionProps}. */
export const attributionPart: LeafPart<"credits", AttributionProps> = {
  element: "credits",
  className: elementHost,
  configure(credits, props) {
    credits.content = props.content;
    credits.regionId = props.regionId;
    credits.started = props.started;
    credits.view = props.view;
    credits.introHeld = props.introHeld ?? false;
    credits.reducedMotion = props.reducedMotion;
    credits.onUserZoom = props.onUserZoom;
  },
};
