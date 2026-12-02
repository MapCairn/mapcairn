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
import { Sheet, useSheetFeed } from "../../chrome/Sheet";
import { useMessages } from "../../services";
import {
  type DirectionsPartProps,
  useDirectionsPart,
} from "./useDirectionsPart";

const noop = () => {};

/** The Directions panel in an open sheet. */
export function DirectionsPanel(props: Omit<DirectionsPartProps, "geometry">) {
  const geometry = useChromeGeometry();
  const directions = useDirectionsPart({ ...props, geometry });
  const id = useId();
  const { t } = useMessages();
  const feed = useSheetFeed();
  return (
    <Sheet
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
