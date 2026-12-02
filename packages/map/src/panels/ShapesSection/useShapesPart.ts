// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useContext } from "react";
import { useChromeLayout } from "../../chrome/layoutContext";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import { useFileOpener, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { UseDraw } from "../../tools/DrawToolbar";
import type { ShapesInputs } from "./shapesBinding";

/** What the Shapes section is drawn from, for the drawing from `useDrawOf`, or nothing without one. */
export function useShapesPart(
  draw: UseDraw | undefined,
): ShapesInputs | undefined {
  const { settings } = useSettings();
  const map = useContext(MapContext)?.adapter ?? null;
  const { layout, viewport, panelEdge } = useChromeLayout();
  const direction = useReadingDirection();
  const canImport = useFileOpener() !== undefined;
  // A link needs a clipboard to reach the person and an address to point at.
  const canCopyLink = !useAnyStandIn("clipboard", "url");
  return (
    draw && {
      draw,
      units: settings.units,
      canImport,
      canCopyLink,
      map,
      geometry: { layout, viewport, panelEdge, direction },
    }
  );
}
