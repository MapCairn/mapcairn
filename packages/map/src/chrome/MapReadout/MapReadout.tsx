// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, UnitSystem } from "@mapcairn/core";
import { useMemo } from "react";
import { useMap } from "../../host";
import { useLandmarkName } from "../../host/useLandmarkName";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { useMessages, usePreferences } from "../../services";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import { readoutContent } from "./readoutContent";

/** Props for {@link MapReadout}. */
export interface MapReadoutProps {
  /** Whether the scale bar is labelled in metric or imperial units. */
  readonly units: UnitSystem;
  /**
   * The position under the pointer, or null to show none. The app passes
   * null on touch devices, where there is no hovering pointer.
   */
  readonly latlng: LatLng | null;
  /**
   * Whether to show the map's zoom level beside the coordinates. The chrome
   * decides it from its layout, so the bottom sheet layout can keep the readout
   * short on a small screen. The credits popover clears the readout either way.
   */
  readonly showZoom: boolean;
  /**
   * Called when the pointer leaves the readout for anything but the map. The
   * map keeps the last position while the pointer moves from it onto the
   * readout, so the coordinates stay put and can be copied; this is where the
   * host clears them.
   */
  readonly onCursorLeave?: () => void;
}

/**
 * The bottom-start readout: the scale bar with the cursor coordinates and
 * zoom level under it. One floating element, for the layout collision test,
 * and a landmark named "Map scale" so its content is inside a landmark.
 *
 * @remarks The readout is drawn by a private element (`ReadoutElement`),
 *   which fades the scale bar when it is idle. This part looks up the words,
 *   asks the map for its resolution and hands the element what it shows. It
 *   reads the map with `useMap()`, so it must sit inside the map context. It
 *   reads nothing from the chrome: the layout reaches it as `showZoom`.
 */
export function MapReadout({
  units,
  latlng,
  showZoom,
  onCursorLeave,
}: MapReadoutProps) {
  const { adapter, view, hostElement } = useMap();
  const { reducedMotion } = usePreferences();
  const messages = useMessages();
  const landmarkName = useLandmarkName("chrome.readout.label");
  const elements = useLoadedPrivateElements();
  const zoom = showZoom ? view.zoom : undefined;
  // The adapter stays the same object while the view moves, so it is asked on
  // each commit: its answer is what changes.
  const metresPerPixel = adapter?.metresPerPixel(view.center.lat) ?? null;
  // A new object would draw the readout again on every commit.
  const content = useMemo(
    () =>
      readoutContent({
        messages,
        landmarkName,
        metresPerPixel,
        units,
        latlng,
        zoom,
      }),
    [messages, landmarkName, metresPerPixel, units, latlng, zoom],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<ReadoutElement>
      tag={elements.value.readout}
      className={elementHost}
      configure={(readout) => {
        readout.content = content;
        readout.zoom = view.zoom;
        readout.hostElement = hostElement;
        readout.reducedMotion = reducedMotion;
        readout.onCursorLeave = onCursorLeave;
      }}
    />
  );
}
