// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { DirectionStop, LatLng, ReadingDirection } from "@mapcairn/core";
import type { ChromeGeometry } from "../chrome/layoutContext";
import type { MapContextValue } from "../host";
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
  /** The map's engine, view and shape, as the map context holds them. */
  readonly map: Pick<MapContextValue, "adapter" | "view" | "projection">;
  /** The feature whose card is open, ringed on the map, or null for none. */
  readonly selected: OverlayScene["selected"];
  /** The draw tool's shapes, handles and preview, or null when there are no shapes. */
  readonly drawn: OverlayScene["drawn"];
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
  /** What the sheet or side panel covers, which decides where the crosshair is. */
  readonly geometry: ChromeGeometry;
  /** The page's reading direction, which decides which side the panel is on. */
  readonly direction: ReadingDirection;
  /** The set of selected features to mark, or null when the map offers no selection. */
  readonly highlights: OverlayScene["highlights"];
}

/**
 * The React side of the map overlays the private element draws. It is given
 * the map and, through `geometry`, where the chrome leaves the map free, and
 * the selected set as `highlights`, and hands the private element (`OverlaysElement`) what it
 * draws as React commits, so a mark never trails the map by a frame. It draws
 * nothing until the map is mounted and the private elements have loaded.
 */
export function ToolOverlays({
  map,
  selected,
  drawn,
  accuracy,
  measure,
  directions,
  pin,
  geometry,
  direction,
  highlights,
}: ToolOverlaysProps) {
  const { adapter, view, projection } = map;
  const { pixel } = useFreeCentre(geometry, map, direction);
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
          selected,
          highlights,
          drawn,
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
