// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, UnitSystem } from "@mapcairn/core";
import {
  EndStack,
  type EndStackProps,
  MapReadout,
  useChromeLayout,
  useEndStackHeight,
  useTourHidden,
} from "../chrome";
import { MapKey, type MapKeyProps } from "../layers";
import { TourCard, type TourCardProps } from "../tools";

/*
 * The parts that fill the chrome's slots take everything as properties. These
 * four read what the chrome measured, which reaches them through context, and
 * pass it on, so each stays a part with no context of its own to read. They
 * are rendered inside `MapChrome` (as slot content), which provides it.
 */

/** Props for {@link ChromeReadout}. */
interface ChromeReadoutProps {
  readonly units: UnitSystem;
  readonly cursor: LatLng | null;
  readonly onCursorLeave: () => void;
}

/**
 * The bottom-start readout. The cursor coordinates need a fine pointer. The
 * zoom level also needs the side panel layout, so a narrow window keeps the
 * coordinates but not the zoom, and a phone has neither: the readout stays as
 * short as the scale bar on a touch screen.
 */
export function ChromeReadout({
  units,
  cursor,
  onCursorLeave,
}: ChromeReadoutProps) {
  const { finePointer, layout } = useChromeLayout();
  return (
    <MapReadout
      units={units}
      latlng={finePointer ? cursor : null}
      showZoom={finePointer && layout === "panel"}
      onCursorLeave={onCursorLeave}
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

/** The tour card, told whether its slot is hidden. */
export function ChromeTourCard(props: Omit<TourCardProps, "hidden">) {
  const hidden = useTourHidden();
  return <TourCard {...props} hidden={hidden} />;
}
