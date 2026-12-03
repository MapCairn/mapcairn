// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MessageCatalogue, UnitSystem } from "@mapcairn/core";
import { useMemo } from "react";
import type { MapContextValue } from "../../host";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import { readoutContent } from "./readoutContent";

/** Props for {@link MapReadout}. */
export interface MapReadoutProps
  extends Pick<MapContextValue, "adapter" | "view" | "hostElement"> {
  /** The catalogue the readout's words come from. */
  readonly messages: MessageCatalogue;
  /** The name of the readout's landmark, with the map's label. */
  readonly landmarkName: string;
  /**
   * The person asked for less motion, so the scale bar stays in view instead
   * of fading when the map is idle.
   */
  readonly reducedMotion: boolean;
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
 *   which fades the scale bar when it is idle. This part takes the catalogue,
 *   the landmark's name, the map (its adapter, view and host) and the motion
 *   preference as properties, asks the adapter for the resolution and hands
 *   the element what it shows. It reads nothing from the chrome: the layout
 *   reaches it as `showZoom`.
 */
export function MapReadout({
  messages,
  landmarkName,
  adapter,
  view,
  hostElement,
  reducedMotion,
  units,
  latlng,
  showZoom,
  onCursorLeave,
}: MapReadoutProps) {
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
