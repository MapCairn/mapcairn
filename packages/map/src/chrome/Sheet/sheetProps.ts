// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  ChromeLayout,
  MessageCatalogue,
  SheetDetent,
} from "@mapcairn/core";
import type { Announce } from "../../ui";
import type { SheetBody } from "./sheetBody";

/**
 * What the map options surface is told: a bottom sheet with peek, half and
 * full detents on narrow screens, and a floating side panel in the panel
 * layout. The chrome element (`MapChromeElement`) draws it outside every inert
 * group, from `sheetPart`, which hands these to the private `SheetElement`.
 * The element holds everything the sheet does: focus, the modal Tab loop,
 * Escape, dragging, the detents and their announcements, and the edges it
 * publishes for the bottom slots.
 */
export interface SheetProps {
  /** The catalogue the sheet's own words and its announcements come from. */
  readonly messages: MessageCatalogue;
  /** Speaks the detent changes through the app-wide announcer. */
  readonly announce: Announce;
  /** The person asked for less motion, so the sheet moves without animating. */
  readonly reducedMotion: boolean;
  /** The element id, for `aria-controls` on the control that opens it. */
  readonly id: string;
  /** What the ids inside the sheet are made from: unique on the page, and the same for as long as the sheet is. */
  readonly idPrefix: string;
  /** Whether the sheet is shown. */
  readonly open: boolean;
  /** The heading text, which also names the dialog or region. */
  readonly title: string;
  /** The app's single close action (Close button and Escape). */
  readonly onClose: () => void;
  /** The current detent. Used only in the sheet layout. */
  readonly detent: SheetDetent;
  /** Called when the person moves the sheet to another detent. The app keeps it and passes it back as `detent`. */
  readonly onDetentChange: (detent: SheetDetent) => void;
  /**
   * Called with true while the sheet is modal (open at the full detent in the
   * sheet layout), and false otherwise. The app passes it on to the chrome
   * element's `modal`, which makes everything else `inert`.
   */
  readonly onModalChange?: (modal: boolean) => void;
  /** Called after the sheet closes, to put focus back where it came from. */
  readonly restoreFocus?: () => void;
  /** Sets `data-testid`. Defaults to the id. */
  readonly testId?: string;
  /**
   * The host's decorative brand container (a mark and name), shown in a row
   * above the side panel's title while it holds something to see. It is
   * `aria-hidden`, so the title stays the accessible name; pass nothing for no
   * row. The bottom sheet draws none.
   */
  readonly brand?: HTMLElement;
  /**
   * What the sheet holds, below its title, or null while it holds nothing. The
   * app passes it only while the sheet is open, so closing unmounts the
   * content and reopening the same section moves focus to it again.
   */
  readonly body?: SheetBody | null;
  /** Bottom sheet on narrow, tall screens, a side panel from 768px wide, or under 500px tall and at least 480px wide. */
  readonly layout: ChromeLayout;
  /** The height of the chrome container, in CSS pixels, from which the detents are taken. */
  readonly viewportHeight: number;
  /** Publishes the sheet's top edge (px from the top of the chrome) so the bottom slots ride above it, and null when closed. */
  readonly publishSheetTop: (px: number | null) => void;
  /** Publishes the top edge on a frame of a drag, which settles the bottom slots without measuring the layout again. */
  readonly publishSheetDrag: (px: number) => void;
  /** Publishes the detent while open in the sheet layout, else null. */
  readonly publishSheetDetent: (detent: SheetDetent | null) => void;
  /** Publishes the panel's far edge while open in the panel layout, else null. */
  readonly publishPanelEdge: (px: number | null) => void;
}
