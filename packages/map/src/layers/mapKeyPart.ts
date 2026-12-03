// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../lit/leafPart";
import type { MapKeyProps } from "./MapKey";
import { elementHost } from "./MapKey.css";
import type { MapKeyElement } from "./MapKeyElement";

/** The map key as a part: the key element, set from {@link MapKeyProps}. */
export const mapKeyPart: LeafPart<MapKeyElement, MapKeyProps> = {
  element: "mapKey",
  className: elementHost,
  configure(key, props) {
    key.content = props.content;
    key.viewport = props.viewport;
    key.defaultMinimised = props.defaultMinimised;
    key.idPrefix = props.idPrefix;
  },
};
