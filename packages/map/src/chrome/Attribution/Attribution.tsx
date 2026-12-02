// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ViewState } from "@mapcairn/core";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { elementHost } from "./Attribution.css";
import type { CreditsElement } from "./CreditsElement";
import type { CreditsContent } from "./creditsContent";
import type { CreditsInputs } from "./creditsSession";

export type { AttributionAboutLink } from "./creditsContent";

/** Props for {@link Attribution}. */
export interface AttributionProps {
  /**
   * What the credits say: the active basemap's credits plus the engine's, the
   * data layers' that are on and the host's About link, with the names of the
   * button and the region. Hand over the same object until a word changes, or
   * the credits draw again on every commit.
   */
  readonly content: CreditsContent;
  /** The id of the credits region, which the button names in `aria-controls`. Unique to the map. */
  readonly regionId: string;
  /** The map has started, which the first showing waits for. */
  readonly started: boolean;
  /** Where the map is, so a move closes the credits. */
  readonly view: ViewState;
  /** The person prefers reduced motion, so the credits do not fade. */
  readonly reducedMotion: boolean;
  /** Subscribes to the zooms the person makes, which close the credits. */
  readonly onUserZoom: CreditsInputs["onUserZoom"];
  /**
   * Holds the first showing back while the host has another card on the map
   * (its first-visit tour), so the two are not on screen together. The host
   * decides when that matters, for instance by layout. The hold ends by
   * itself on the first zoom the person makes, the first time the map moves,
   * or after `ATTRIBUTION_HOLD_MAX_MS`, and the credits then show for the
   * full time. The button opens them at any moment, and opening them counts
   * as the first showing.
   */
  readonly introHeld?: boolean;
}

/**
 * The map credits for the bottom-end slot: a compact "Map credits" button
 * (a 44 px target around a small info glyph) that expands into a labelled
 * region of credit links built with `buildAttribution`.
 *
 * @remarks The credits are shown by themselves once, when the map has
 *   started, because the OpenStreetMap attribution guidelines allow them to
 *   be collapsed only after they have been seen. That first showing moves no
 *   focus and is a plain region, not a dialog or live region, so nothing is
 *   announced. It collapses on the first map interaction (a zoom the person
 *   makes, the map moving, a press outside it) or after
 *   `ATTRIBUTION_INTRO_MS`, whichever comes first, fading out unless reduced
 *   motion is on. Focus moving into it during that time keeps it open as if
 *   the person had opened it. A host with another card on the map (its
 *   first-visit tour) holds the first showing back with `introHeld`, and it
 *   starts, for the full time, when the hold ends.
 *
 *   After that it behaves as a popover the person opens. It opens above the
 *   bottom row, clear of the readout beside the button; where it starts a gap
 *   after the readout's end edge, so the two share no width, it sits next to
 *   the button instead of rising over the readout's height, and it is
 *   measured again when the readout resizes or slides sideways. If the
 *   credits would scroll there, it moves beside the end stack before it is
 *   painted, where
 *   `MapChrome` measures more room; it scrolls only if that is not enough
 *   either. Opening moves focus to the first link.
 *   The popover closes on Escape, on a second press of the button, on a
 *   pointer down outside it, and when the map moves; if focus was inside it,
 *   focus goes back to the button with an explicit `focus()` (Safari does not
 *   focus buttons on click). Once drawn, the credits are reachable through the
 *   button, and nothing here hides or removes them.
 *
 *   The credits are drawn by a private element (`CreditsElement`), which keeps
 *   their state. This part hands the element the words and what it must know
 *   of the map, all as properties: it reads neither the services nor the map.
 *   It draws nothing until the private elements have loaded, so a view a
 *   server drew has no credits button before then, and none if they cannot be
 *   loaded.
 */
export function Attribution({
  content,
  regionId,
  started,
  view,
  reducedMotion,
  onUserZoom,
  introHeld = false,
}: AttributionProps) {
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<CreditsElement>
      tag={elements.value.credits}
      className={elementHost}
      configure={(credits) => {
        credits.content = content;
        credits.regionId = regionId;
        credits.started = started;
        credits.view = view;
        credits.introHeld = introHeld;
        credits.reducedMotion = reducedMotion;
        credits.onUserZoom = onUserZoom;
      }}
    />
  );
}
