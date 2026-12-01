// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { isSettingsSection } from "@mapcairn/core";
import { useLayersPart } from "../../layers/useLayersPart";
import { drawingForImage } from "../../tools/DrawToolbar";
import { useBasemapPart } from "../BasemapPicker/useBasemapPart";
import { useExportPart } from "../ExportSection/useExportPart";
import { useHelpPart } from "../HelpSection/useHelpPart";
import { usePinPart } from "../PinSection/usePinPart";
import { useSettingsPart } from "../SettingsSection/useSettingsPart";
import { useShapesPart } from "../ShapesSection/useShapesPart";
import type { SheetContentProps } from "./sheetContentProps";
import type { SheetParts } from "./sheetParts";

/**
 * The parts of the sheet's content, each with what it is drawn from: Settings
 * and Help for the `settings` and `help` sections, and Basemap, Pin, Layers,
 * Shapes and Save image for any other section or none. It reads what both
 * groups need whichever it returns, so that one component can draw either.
 * Read it inside the chrome: outside it the parts that follow the panel are
 * handed the layout of a bare sheet.
 */
export function useSheetContentParts({
  section,
  basemapId,
  onBasemapChange,
  pin,
  onDropPin,
  layers,
  draw,
  onShowOnMap,
  showTurnOffAll,
  intro,
  imageCredits,
  privacyHref,
  privacyNote,
  onStartTour,
  about,
  hasSearch,
  shortcuts,
}: SheetContentProps): SheetParts {
  const settings = useSettingsPart({ privacyHref, privacyNote });
  const help = useHelpPart({
    startTour: onStartTour,
    about,
    hasSearch,
    shortcuts,
  });
  const options: SheetParts = {
    basemap: useBasemapPart({ value: basemapId, onChange: onBasemapChange }),
    pin: usePinPart({ pin, dropPin: onDropPin }),
    layers: useLayersPart({ layers, onShowOnMap, showTurnOffAll, intro }),
    shapes: useShapesPart(draw),
    export: useExportPart({
      credits: imageCredits,
      drawing: draw ? drawingForImage(draw.shapes) : undefined,
    }),
  };
  return isSettingsSection(section ?? null) ? { settings, help } : options;
}
