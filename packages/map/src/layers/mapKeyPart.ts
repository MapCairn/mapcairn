// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../lit/leafPart";
import { elementHost } from "./MapKey.css";
import type { MapKeyProps } from "./mapKeyProps";

/** The map key as a part: the key element, set from {@link MapKeyProps}. */
export const mapKeyPart: LeafPart<"mapKey", MapKeyProps> = {
  element: "mapKey",
  className: elementHost,
  configure(key, props) {
    key.content = props.content;
    key.viewport = props.viewport;
    key.defaultMinimised = props.defaultMinimised;
    key.idPrefix = props.idPrefix;
  },
};
