// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import { type Ref, useContext, useImperativeHandle } from "react";
import { PinSectionFocus } from "../panels/PinSection/pinSectionFocus";
import { PinCard } from "../tools/PinCard";

/** What the chrome can ask of a drawn {@link MountedPinCard}. */
export interface PinCardHandle {
  /** Moves focus to the heading of the Pin section that holds the card. */
  readonly focusSection: () => void;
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
 * search provider are real ones. Clearing the pin removes the card, so focus
 * moves to the section's heading first, which stays while the sheet does.
 */
export function MountedPinCard({
  position,
  onClear,
  lookupNote,
  ref,
}: MountedPinCardProps) {
  const focusSection = useContext(PinSectionFocus);
  useImperativeHandle(ref, () => ({ focusSection }), [focusSection]);
  return (
    <PinCard
      position={position}
      headingLevel={4}
      lookupNote={lookupNote}
      onClear={() => {
        focusSection();
        onClear();
      }}
    />
  );
}
