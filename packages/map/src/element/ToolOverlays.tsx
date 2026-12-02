// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { DirectionStop, LatLng } from "@mapcairn/core";
import { useMap } from "../host";
import type {
  OverlayScene,
  OverlaysElement,
} from "../host/overlays/OverlaysElement";
import { layer } from "../host/overlays/overlays.css";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useFreeCentre } from "../tools/Directions/useFreeCentre";

/** Props for {@link ToolOverlays}. */
export interface ToolOverlaysProps {
  /** The circle round a found location, or null for none. */
  readonly accuracy: OverlayScene["accuracy"];
  /** The measuring tool's points while it is open, or null. */
  readonly measure: OverlayScene["measure"];
  /** The directions stops, and whether to show the crosshair for the next one. */
  readonly directions: {
    readonly stops: readonly DirectionStop[];
    readonly showCrosshair: boolean;
  };
  /** Where the dropped pin's tip points, or null for no pin. */
  readonly pin: LatLng | null;
}

/**
 * The React side of the tool overlays: reads the map and where the chrome
 * leaves the map free, and hands the private element (`OverlaysElement`) what
 * it draws as React commits, so a mark never trails the map by a frame. Put it
 * inside `MapView`, after `MapOverlayLayer`, so its layer stacks above that
 * one. It draws nothing until the map is mounted and the private elements have
 * loaded.
 */
export function ToolOverlays({
  accuracy,
  measure,
  directions,
  pin,
}: ToolOverlaysProps) {
  const { adapter, view, projection } = useMap();
  const { pixel } = useFreeCentre();
  const elements = useLoadedPrivateElements();
  if (!adapter || elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<OverlaysElement>
      tag={elements.value.overlays}
      className={layer}
      configure={(overlays) => {
        overlays.scene = {
          map: adapter,
          view,
          projection,
          accuracy,
          measure,
          directions: {
            stops: directions.stops,
            crosshairAt: directions.showCrosshair ? pixel : null,
          },
          pin,
        };
      }}
    />
  );
}
