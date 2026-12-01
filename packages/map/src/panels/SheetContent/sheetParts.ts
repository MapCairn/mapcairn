// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LayersInputs } from "../../layers/layersBinding";
import type { BasemapInputs } from "../BasemapPicker/basemapBinding";
import type { ExportInputs } from "../ExportSection/exportBinding";
import type { HelpInputs } from "../HelpSection/helpBinding";
import type { PinInputs } from "../PinSection/pinBinding";
import type { SettingsInputs } from "../SettingsSection/settingsBinding";
import type { ShapesInputs } from "../ShapesSection/shapesBinding";

/**
 * The parts the sheet's content can hold, each with what it is drawn from. A
 * part is drawn when its parent hands it over, so the content holds no rule
 * about which sheet is open.
 */
export interface SheetParts {
  readonly settings?: SettingsInputs;
  readonly help?: HelpInputs;
  readonly basemap?: BasemapInputs;
  readonly pin?: PinInputs;
  readonly layers?: LayersInputs;
  readonly shapes?: ShapesInputs;
  readonly export?: ExportInputs;
}

/** A part's name. A part that is a sheet section is named as its `SheetSection` is. */
export type SheetPartName = keyof SheetParts;
