// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { isSettingsSection } from "@mapcairn/core";
import { drawingForImage } from "../../tools/DrawToolbar";
import { basemapPart } from "../BasemapPicker/basemapPart";
import { exportPart } from "../ExportSection/exportPart";
import { helpPart } from "../HelpSection/helpPart";
import { pinPart } from "../PinSection/pinPart";
import { settingsPart } from "../SettingsSection/settingsPart";
import type { SheetContentProps } from "./sheetContentProps";
import type { SheetPartServices } from "./sheetPartServices";
import type { SheetParts } from "./sheetParts";

/**
 * The parts of the sheet's content, each with what it is drawn from: Settings
 * and Help for the `settings` and `help` sections, and Basemap, Pin, Layers,
 * Shapes and Save image for any other section or none. It builds what both
 * groups need whichever it returns, so that one component can draw either.
 * What the parts take from the services comes in as `services`.
 */
export function sheetContentParts(
  {
    section,
    basemapId,
    onBasemapChange,
    pin,
    onDropPin,
    onShowPin,
    layersPart,
    shapesPart,
    imageShapes,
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
    pin: pinPart({ pin, dropPin: onDropPin, showPin: onShowPin }, services.pin),
    layers: layersPart,
    shapes: shapesPart,
    export: exportPart(
      {
        credits: imageCredits,
        drawing: imageShapes ? drawingForImage(imageShapes) : undefined,
      },
      services.export,
    ),
  };
  return isSettingsSection(section ?? null) ? { settings, help } : options;
}
