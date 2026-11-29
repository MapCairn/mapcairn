// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import { type Ref, useContext, useImperativeHandle, useRef } from "react";
import { PinSectionFocus } from "../panels/PinSection/pinSectionFocus";
import { PinCard } from "../tools/PinCard";

/** What the chrome can ask of a drawn {@link MountedPinCard}. */
export interface PinCardHandle {
  /** Moves focus to the heading of the card, so a newly dropped pin is read. */
  readonly focusCard: () => void;
}

/** Props for {@link MountedPinCard}. */
export interface MountedPinCardProps {
  /** Where the pin is. */
  readonly position: LatLng;
  readonly onClear: () => void;
  /** The page's note on what the address lookup sends, in place of the default. */
  readonly lookupNote?: string;
  readonly ref: Ref<PinCardHandle>;
}

/**
 * The card of a mounted map's pin, drawn inside the Pin section: the
 * coordinates, and Copy and the address lookup when the map's clipboard and
 * search provider are real ones. A newly dropped pin takes focus on the card's
 * heading, without scrolling, because the sheet is already scrolling the Pin
 * section into view. Clearing the pin removes the card, so focus moves to the
 * section's heading first, which stays while the sheet does.
 */
export function MountedPinCard({
  position,
  onClear,
  lookupNote,
  ref,
}: MountedPinCardProps) {
  const focusSection = useContext(PinSectionFocus);
  const heading = useRef<HTMLHeadingElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      focusCard: () => heading.current?.focus({ preventScroll: true }),
    }),
    [],
  );
  return (
    <PinCard
      position={position}
      headingLevel={4}
      headingRef={heading}
      lookupNote={lookupNote}
      onClear={() => {
        focusSection();
        onClear();
      }}
    />
  );
}
