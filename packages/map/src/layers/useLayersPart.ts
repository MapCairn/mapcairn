// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFormatterRegistry } from "@mapcairn/core";
import { useContext } from "react";
import { useChromeLayout } from "../chrome/layoutContext";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { MapContext } from "../host";
import { useFileSaver, usePreferences } from "../services";
import type { LayersInputs } from "./layersBinding";
import type { DataLayers } from "./useDataLayers";

const DEFAULT_FORMATTERS = createFormatterRegistry();

/** What the Layers section is told from outside the sheet's content. */
export interface LayersPartProps
  extends Pick<LayersInputs, "intro" | "onShowOnMap">,
    Partial<Pick<LayersInputs, "formatters" | "showTurnOffAll">> {
  /** The layers state, from `useDataLayersOf`. Without it there is no part. */
  readonly layers?: DataLayers;
}

/**
 * What the Layers section is drawn from, or nothing without layers. The
 * formatters default to the built-ins, and "Turn off all layers" is offered
 * unless the host passes false.
 */
export function useLayersPart({
  layers,
  formatters = DEFAULT_FORMATTERS,
  showTurnOffAll = true,
  intro,
  onShowOnMap,
}: LayersPartProps): LayersInputs | undefined {
  // Read optionally, so the section also renders outside a map (a test, a guide).
  const map = useContext(MapContext)?.adapter ?? null;
  const saver = useFileSaver();
  const { reducedMotion, online } = usePreferences();
  const { layout, viewport, panelEdge, mapKeyClearance } = useChromeLayout();
  const direction = useReadingDirection();
  return (
    layers && {
      layers,
      online: online !== false,
      formatters,
      geometry: {
        layout,
        viewport,
        panelEdge,
        direction,
        mapKeyClearance,
      },
      showTurnOffAll,
      intro,
      map,
      reducedMotion,
      saver,
      onShowOnMap,
    }
  );
}
