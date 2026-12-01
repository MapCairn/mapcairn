// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SheetSection } from "@mapcairn/core";
import { type Ref, useEffect, useId, useImperativeHandle, useRef } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages, usePreferences } from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import { elementHost } from "../Section/Section.css";
import type { SheetContentElement } from "./SheetContentElement";
import type { SheetParts } from "./sheetParts";

/** What the sheet can ask of the Pin section's card. */
export interface PinCardHandle {
  /** Moves focus to the heading of the card, so a newly dropped pin is read. */
  readonly focusCard: () => void;
}

/** Props for {@link SheetFrame}. */
export interface SheetFrameProps {
  /** The parts to draw. */
  readonly parts: SheetParts;
  /** The section to bring into view when it changes. */
  readonly section?: SheetSection;
  /** Receives what can be asked of the pin's card, which is there while a pin is. */
  readonly pinCardRef?: Ref<PinCardHandle>;
}

/**
 * The React side of the sheet's content: draws the private element
 * (`SheetContentElement`) and hands it the words, the announcer and the parts.
 *
 * @remarks After each commit it has the element bring a new section into view
 *   and answer a tap on the map. React runs this effect before the sheet's
 *   own, which focuses the sheet's title as it opens, and the element moves
 *   focus later, so the title keeps its focus then and the card of a tap takes
 *   it from the title.
 */
export function SheetFrame({ parts, section, pinCardRef }: SheetFrameProps) {
  const messages = useMessages();
  const announce = useAnnounce();
  const { reducedMotion } = usePreferences();
  const idPrefix = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<SheetContentElement>(null);
  useImperativeHandle(
    pinCardRef,
    () => ({ focusCard: () => element.current?.focusCard() }),
    [],
  );
  // Noted on every commit, with or without the element, so a section that was
  // open while the elements loaded is not new when they arrive.
  const noted = useRef<SheetSection>(undefined);
  useEffect(() => {
    const opened = section === noted.current ? undefined : section;
    noted.current = section;
    element.current?.arrive(opened);
  });

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<SheetContentElement>
      tag={elements.value.sheetContent}
      className={elementHost}
      elementRef={element}
      configure={(content) => {
        content.idPrefix = idPrefix;
        content.messages = messages;
        content.announce = announce;
        content.reducedMotion = reducedMotion;
        content.parts = parts;
      }}
    />
  );
}
