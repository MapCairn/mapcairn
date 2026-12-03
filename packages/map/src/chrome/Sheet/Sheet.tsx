// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  ChromeLayout,
  MessageCatalogue,
  SheetDetent,
} from "@mapcairn/core";
import { type Ref, useImperativeHandle, useRef, useState } from "react";
import { Leaf } from "../../lit/Leaf";
import type { Announce } from "../../ui";
import type { SheetElement } from "./SheetElement";
import type { SheetBody } from "./sheetBody";
import { sheetPart } from "./sheetPart";
import { createSheetWords } from "./sheetWords";

/** What the sheet can be asked of the Pin section's card. */
export interface PinCardHandle {
  /** Moves focus to the heading of the card, so a newly dropped pin is read. */
  readonly focusCard: () => void;
}

/** Props for {@link Sheet}. */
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
   * sheet layout), and false otherwise. The app passes it on to `MapChrome`'s
   * `modal`, which makes everything else `inert`.
   */
  readonly onModalChange?: (modal: boolean) => void;
  /** Called after the sheet closes, to put focus back where it came from. */
  readonly restoreFocus?: () => void;
  /** Sets `data-testid`. Defaults to the id. */
  readonly testId?: string;
  /**
   * The host's decorative brand container (a mark and name), shown in a row
   * above the title while it holds something to see. It is `aria-hidden`, so
   * the title stays the accessible name; pass nothing for no row. In the sheet
   * layout the row is left out at the peek detent, where there is no room for
   * it.
   */
  readonly brand?: HTMLElement;
  /**
   * What the sheet holds, below its title, or null while it holds nothing. The
   * app passes it only while the sheet is open, so closing unmounts the
   * content and reopening the same section moves focus to it again.
   */
  readonly body?: SheetBody | null;
  /**
   * Receives what can be asked of the Pin section's card, which is there while
   * a pin is. It is there whichever group the sheet draws, and does nothing
   * while the Pin section is not drawn.
   */
  readonly pinCardRef?: Ref<PinCardHandle>;
  /** Bottom sheet on narrow, tall screens, a side panel from 768px wide or under 500px tall. */
  readonly layout: ChromeLayout;
  /** The height of the chrome container, in CSS pixels, from which the detents are taken. */
  readonly viewportHeight: number;
  /** Publishes the sheet's top edge (px from the top of the chrome) so the bottom slots ride above it, and null when closed. */
  readonly publishSheetTop: (px: number | null) => void;
  /** Publishes the detent while open in the sheet layout, else null. */
  readonly publishSheetDetent: (detent: SheetDetent | null) => void;
  /** Publishes the panel's far edge while open in the panel layout, else null. */
  readonly publishPanelEdge: (px: number | null) => void;
}

/**
 * The map options surface: a bottom sheet with peek, half and full detents on
 * narrow screens, and a floating side panel in the panel layout. Rendered by
 * the app into `MapChrome`'s `sheet` slot, outside the inert wrapper.
 *
 * @remarks It is drawn by a private element (`SheetElement`), which holds
 *   everything it does: focus, the modal Tab loop, Escape, dragging, the
 *   detents and their announcements, and the edges it publishes for the
 *   bottom slots. This part takes the layout, where to publish the edges, the
 *   catalogue, the announcer and the motion preference as properties, builds
 *   the words and hands them over. It is absent until the private elements have loaded,
 *   which `MapView` waits for before it draws anything, and it draws only in a
 *   browser.
 */
export function Sheet({ pinCardRef, ...sheet }: SheetProps) {
  const element = useRef<SheetElement>(null);
  const [wordsOf] = useState(createSheetWords);
  useImperativeHandle(
    pinCardRef,
    () => ({ focusCard: () => element.current?.focusCard() }),
    [],
  );

  return (
    <Leaf
      part={sheetPart}
      props={{ ...sheet, words: wordsOf(sheet.messages) }}
      elementRef={element}
    />
  );
}
