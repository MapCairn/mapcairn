// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MessageCatalogue, UnitSystem } from "@mapcairn/core";
import type { MapContextValue } from "../../host";

/**
 * What the bottom-start readout is drawn from: the scale bar with the cursor
 * coordinates and zoom level under it. One floating element, for the layout
 * collision test, and a landmark named "Map scale" so its content is inside a
 * landmark.
 *
 * @remarks The readout is drawn by a private element (`ReadoutElement`),
 *   which fades the scale bar when it is idle. `createReadoutPartProps` takes
 *   these as properties, asks the adapter for the resolution and hands the
 *   element what it shows. It reads nothing from the chrome: the layout
 *   reaches it as `showZoom`.
 */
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
