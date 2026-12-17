// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./Sheet.css";
import type { SheetProps } from "./sheetProps";
import type { SheetWords } from "./sheetWords";

/** What {@link sheetPart} sets its element from. */
export interface SheetPartProps extends SheetProps {
  /** The sheet's own words (`sheetWords`). Hand over the same object until the catalogue changes, or the sheet draws again on every commit. */
  readonly words: SheetWords;
}

/** The sheet as a part: the sheet element, set from {@link SheetPartProps}. */
export const sheetPart: LeafPart<"sheet", SheetPartProps> = {
  element: "sheet",
  className: elementHost,
  configure(element, props) {
    element.surfaceId = props.id;
    element.testId = props.testId ?? props.id;
    element.idPrefix = props.idPrefix;
    element.open = props.open;
    element.heading = props.title;
    element.layout = props.layout;
    element.detent = props.detent;
    element.viewportHeight = props.viewportHeight;
    element.words = props.words;
    element.messages = props.messages;
    element.brand = props.brand;
    element.body = props.body ?? null;
    element.announce = props.announce;
    element.reducedMotion = props.reducedMotion;
    element.onClose = props.onClose;
    element.onDetentChange = props.onDetentChange;
    element.onModalChange = props.onModalChange;
    element.restoreFocus = props.restoreFocus;
    element.publishSheetTop = props.publishSheetTop;
    element.publishSheetDrag = props.publishSheetDrag;
    element.publishSheetDetent = props.publishSheetDetent;
    element.publishPanelEdge = props.publishPanelEdge;
  },
};
