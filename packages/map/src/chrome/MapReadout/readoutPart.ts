// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import type { MapReadoutProps } from "./MapReadout";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import type { ReadoutContent } from "./readoutContent";

/** What {@link readoutPart} sets its element from. */
export interface ReadoutPartProps
  extends Pick<
    MapReadoutProps,
    "view" | "hostElement" | "reducedMotion" | "onCursorLeave"
  > {
  /** What the readout says (`readoutContent`). Hand over the same object until a word or a figure changes. */
  readonly content: ReadoutContent;
}

/** The readout as a part: the readout element, set from {@link ReadoutPartProps}. */
export const readoutPart: LeafPart<ReadoutElement, ReadoutPartProps> = {
  element: "readout",
  className: elementHost,
  configure(readout, props) {
    readout.content = props.content;
    readout.zoom = props.view.zoom;
    readout.hostElement = props.hostElement;
    readout.reducedMotion = props.reducedMotion;
    readout.onCursorLeave = props.onCursorLeave;
  },
};
