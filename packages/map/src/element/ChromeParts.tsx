// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import type { ReactNode } from "react";
import {
  EndStack,
  type EndStackProps,
  MapReadout,
  type MapReadoutProps,
  Sheet,
  type SheetFeed,
  type SheetProps,
  useChromeGeometry,
  useChromeLayout,
  useEndStackHeight,
  useSheetFeed,
  useTourHidden,
} from "../chrome";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { type MapContextValue, useMap } from "../host";
import { MapKey, type MapKeyProps } from "../layers";
import {
  type DirectionsPanelInputs,
  type DirectionsPartProps,
  directionsPart,
  type FreeCentreMap,
  MapDirections,
  type MapDirectionsProps,
  TourCard,
  type TourCardProps,
  useDirectionsServices,
} from "../tools";
import type { MapBindingsInputs } from "./mapBindings";
import { ToolOverlays, type ToolOverlaysProps } from "./ToolOverlays";
import { useMapBindings } from "./useMapBindings";

/*
 * The parts that fill the chrome's slots take everything as properties. These
 * four read what the chrome measured, which reaches them through context, and
 * pass it on, so each stays a part with no context of its own to read. They
 * are rendered inside `MapChrome` (as slot content), which provides it.
 */

/** Props for {@link ChromeReadout}. */
interface ChromeReadoutProps
  extends Pick<
    MapReadoutProps,
    | "messages"
    | "landmarkName"
    | "adapter"
    | "view"
    | "hostElement"
    | "reducedMotion"
    | "units"
    | "onCursorLeave"
  > {
  readonly cursor: LatLng | null;
}

/**
 * The bottom-start readout. The cursor coordinates need a fine pointer. The
 * zoom level also needs the side panel layout, so a narrow window keeps the
 * coordinates but not the zoom, and a phone has neither: the readout stays as
 * short as the scale bar on a touch screen.
 */
export function ChromeReadout({ cursor, ...props }: ChromeReadoutProps) {
  const { finePointer, layout } = useChromeLayout();
  return (
    <MapReadout
      {...props}
      latlng={finePointer ? cursor : null}
      showZoom={finePointer && layout === "panel"}
    />
  );
}

/** The end stack, told how tall the chrome lets it be. */
export function ChromeEndStack(props: Omit<EndStackProps, "availableHeight">) {
  const availableHeight = useEndStackHeight();
  return <EndStack {...props} availableHeight={availableHeight} />;
}

/** The map key, told the size of the chrome, which decides how it starts. */
export function ChromeMapKey(props: Omit<MapKeyProps, "viewport">) {
  const { viewport } = useChromeLayout();
  return <MapKey {...props} viewport={viewport} />;
}

/** The sheet, told the layout and where to publish the edges the bottom slots follow. */
export function ChromeSheet(props: Omit<SheetProps, keyof SheetFeed>) {
  const feed = useSheetFeed();
  return <Sheet {...props} {...feed} />;
}

/** The map overlays, told what the sheet or side panel covers. */
export function ChromeToolOverlays(props: Omit<ToolOverlaysProps, "geometry">) {
  const geometry = useChromeGeometry();
  return <ToolOverlays {...props} geometry={geometry} />;
}

/** Directions on the map, told what the sheet or side panel covers. */
export function ChromeMapDirections(
  props: Omit<MapDirectionsProps, "geometry">,
) {
  const geometry = useChromeGeometry();
  return <MapDirections {...props} geometry={geometry} />;
}

/** What the Directions panel is drawn from, told what the sheet or side panel covers. */
export function useChromeDirectionsPart(
  props: DirectionsPartProps,
  map: FreeCentreMap,
): DirectionsPanelInputs {
  const services = useDirectionsServices(
    useChromeGeometry(),
    map,
    useReadingDirection(),
  );
  return directionsPart(props, services);
}

/**
 * Hands a render function the map the map context holds, for the parts drawn
 * inside the map region that take the map's state as properties. It also
 * keeps the map's bindings (`useMapBindings`) while the engine is there. Put
 * it inside `MapView`.
 */
export function ChromeMap({
  bindings,
  children,
}: {
  /** What the layers session and the draw tool are connected to the engine with. */
  readonly bindings: MapBindingsInputs;
  readonly children: (map: MapContextValue) => ReactNode;
}) {
  const map = useMap();
  useMapBindings(map.adapter, bindings);
  return <>{children(map)}</>;
}

/** The tour card, told whether its slot is hidden. */
export function ChromeTourCard(props: Omit<TourCardProps, "hidden">) {
  const hidden = useTourHidden();
  return <TourCard {...props} hidden={hidden} />;
}
