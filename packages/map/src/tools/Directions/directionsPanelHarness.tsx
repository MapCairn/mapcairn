// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Test support: the sheet, open, holding the Directions panel, which reads the
 * services and the map as the app reads them, so a test of the panel runs its
 * real hook, binding and element inside the real sheet. The app never imports
 * this.
 */
import { useId } from "react";
import { useChromeGeometry } from "../../chrome/layoutContext";
import { WiredSheet } from "../../chrome/MapChrome/chromeTestHarness";
import { useSheetFeed } from "../../chrome/Sheet";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { useMap } from "../../host";
import { useMessages } from "../../services";
import { type DirectionsPartProps, directionsPart } from "./directionsPart";
import { useDirectionsServices } from "./useDirectionsServices";

const noop = () => {};

/** The Directions panel in an open sheet. */
export function DirectionsPanel(props: DirectionsPartProps) {
  const services = useDirectionsServices(
    useChromeGeometry(),
    useMap(),
    useReadingDirection(),
  );
  const directions = directionsPart(props, services);
  const id = useId();
  const { t } = useMessages();
  const feed = useSheetFeed();
  return (
    <WiredSheet
      {...feed}
      id={id}
      open
      title={t("app.sheetTitle.directions", {})}
      detent="half"
      onClose={noop}
      onDetentChange={noop}
      body={{ directions }}
    />
  );
}
