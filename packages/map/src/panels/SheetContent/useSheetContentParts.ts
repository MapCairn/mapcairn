// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { isSettingsSection } from "@mapcairn/core";
import { useLayersPart } from "../../layers/useLayersPart";
import { drawingForImage } from "../../tools/DrawToolbar";
import { basemapPart } from "../BasemapPicker/basemapPart";
import { exportPart } from "../ExportSection/exportPart";
import { helpPart } from "../HelpSection/helpPart";
import { pinPart } from "../PinSection/pinPart";
import { settingsPart } from "../SettingsSection/settingsPart";
import { useShapesPart } from "../ShapesSection/useShapesPart";
import type { SheetContentProps } from "./sheetContentProps";
import type { SheetPartServices } from "./sheetPartServices";
import type { SheetParts } from "./sheetParts";

/**
 * The parts of the sheet's content, each with what it is drawn from: Settings
 * and Help for the `settings` and `help` sections, and Basemap, Pin, Layers,
 * Shapes and Save image for any other section or none. It reads what both
 * groups need whichever it returns, so that one component can draw either.
 * Read it inside the chrome: outside it the parts that follow the panel are
 * handed the layout of a bare sheet. What the parts take from the services
 * comes in as `services`.
 */
export function useSheetContentParts(
  {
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
  }: SheetContentProps,
  services: SheetPartServices,
): SheetParts {
  const settings = settingsPart(
    { privacyHref, privacyNote },
    services.settings,
  );
  const help = helpPart(
    { startTour: onStartTour, about, hasSearch, shortcuts },
    services.help,
  );
  const options: SheetParts = {
    basemap: basemapPart(
      { value: basemapId, onChange: onBasemapChange },
      services.basemap,
    ),
    pin: pinPart({ pin, dropPin: onDropPin }, services.pin),
    layers: useLayersPart({ layers, onShowOnMap, showTurnOffAll, intro }),
    shapes: useShapesPart(draw),
    export: exportPart(
      {
        credits: imageCredits,
        drawing: draw ? drawingForImage(draw.shapes) : undefined,
      },
      services.export,
    ),
  };
  return isSettingsSection(section ?? null) ? { settings, help } : options;
}
