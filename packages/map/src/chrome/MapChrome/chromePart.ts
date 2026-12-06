// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapKeyProps } from "../../layers/mapKeyProps";
import type { LeafElements, LeafPart } from "../../lit/leafPart";
import type { DrawToolbarProps } from "../../tools/DrawToolbar/drawToolbarProps";
import type { MeasureToolbarProps } from "../../tools/MeasureToolbar/measureToolbarProps";
import type { SearchPillProps } from "../../tools/SearchPill/searchPillProps";
import type { TourCardProps } from "../../tools/Tour/tourCardProps";
import type { StatusMessageProps } from "../../ui/StatusMessage/statusMessageProps";
import type { AttributionProps } from "../Attribution/attributionProps";
import type { EndStackProps } from "../EndStack/endStackProps";
import type { MapReadoutProps } from "../MapReadout/readoutProps";
import type { SheetProps } from "../Sheet/sheetProps";
import type { ToolBarProps } from "../ToolBar/toolBarProps";
import type { ChromeSession, ChromeState } from "./chromeSession";
import { elementHost } from "./MapChrome.css";

/** One thing the bottom centre draws. */
export type BottomCentreUse =
  | {
      readonly kind: "banner";
      readonly banner: {
        /** Changes with the banner, so a different one is drawn afresh in place of the last. */
        readonly key: string;
        readonly props: StatusMessageProps;
      };
    }
  | { readonly kind: "measure"; readonly props: MeasureToolbarProps }
  | { readonly kind: "identify"; readonly props: StatusMessageProps }
  | { readonly kind: "locating"; readonly props: StatusMessageProps }
  | { readonly kind: "draw"; readonly props: DrawToolbarProps };

/** What {@link chromePart} sets its element from. */
export interface ChromePartProps {
  /** The session that measures this chrome. The element is its only writer. */
  readonly session: ChromeSession;
  /** The state the session is in: the chrome draws this, and tells the session it did. */
  readonly state: ChromeState;
  /** True while the sheet is modal: everything but the sheet becomes `inert`. */
  readonly modal: boolean;
  /**
   * Whether the map is wrapped in the page's `main` landmark. Read once, when
   * the element first draws: a change of the choice remounts the map.
   */
  readonly mainLandmark: boolean;
  /** In the panel layout, whether the tour card sits against the search column or the end stack. */
  readonly tourSide: "start" | "end";
  /** Search pill. */
  readonly topStart?: SearchPillProps;
  /** The tour card, hidden or not (`hidden`), or null or absent when there is none. */
  readonly tour?: TourCardProps | null;
  /** The bar of labelled tool buttons: Layers, Directions, Draw and Settings. */
  readonly bar?: ToolBarProps;
  /** Compass, main control group and zoom group. */
  readonly endStack?: EndStackProps;
  /** The sheet (bottom sheet or side panel), outside every inert group. */
  readonly sheet?: SheetProps;
  /** The key to the layers that are on. */
  readonly mapKey?: MapKeyProps;
  /** Scale bar, cursor coordinates and zoom level. */
  readonly bottomStart?: MapReadoutProps;
  /** What the bottom centre draws, in order, or null or absent when it draws nothing. */
  readonly bottomCentre?: readonly BottomCentreUse[] | null;
  /** Attribution. */
  readonly bottomEnd?: AttributionProps;
}

/** The chrome as a part: the chrome element, set from {@link ChromePartProps}. */
export const chromePart: LeafPart<"chrome", ChromePartProps> = {
  element: "chrome",
  className: elementHost,
  configure(chrome, props) {
    chrome.session = props.session;
    chrome.state = props.state;
    chrome.modal = props.modal;
    chrome.mainLandmark = props.mainLandmark;
    chrome.tourSide = props.tourSide;
    chrome.topStart = props.topStart;
    chrome.tour = props.tour ?? null;
    chrome.bar = props.bar;
    chrome.endStack = props.endStack;
    chrome.sheet = props.sheet;
    chrome.mapKey = props.mapKey;
    chrome.bottomStart = props.bottomStart;
    chrome.bottomCentre = props.bottomCentre ?? null;
    chrome.bottomEnd = props.bottomEnd;
  },
};

/** The parts of {@link ChromePartProps} that read the view and the pointer. */
export type ChromeViewProps = Pick<
  ChromePartProps,
  "endStack" | "bottomStart" | "bottomEnd"
>;

/**
 * Sets only the parts a pan, a zoom or a pointer move changes. A part left out
 * keeps what it had, and the other parts keep their properties, so they do
 * not draw again.
 */
export function configureView(
  chrome: LeafElements["chrome"],
  props: ChromeViewProps,
): void {
  if (props.endStack) {
    chrome.endStack = props.endStack;
  }
  chrome.bottomStart = props.bottomStart;
  chrome.bottomEnd = props.bottomEnd;
}
