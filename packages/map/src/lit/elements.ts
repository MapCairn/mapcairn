// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Every private element's definition. Importing this module evaluates Lit,
 * which needs a browser: only `privateElements` imports it, with a dynamic
 * `import()`.
 */
import { defineCredits } from "../chrome/Attribution/CreditsElement";
import { defineEndStack } from "../chrome/EndStack/EndStackElement";
import { defineChrome } from "../chrome/MapChrome/MapChromeElement";
import { defineReadout } from "../chrome/MapReadout/ReadoutElement";
import { defineSheet } from "../chrome/Sheet/SheetElement";
import { defineToolBar } from "../chrome/ToolBar/ToolBarElement";
import { defineOverlays } from "../host/overlays/OverlaysElement";
import { defineCatalogueStatus } from "../layers/CatalogueStatusElement";
import { defineDateTimeControl } from "../layers/DateTimeControlElement";
import { defineFeatureCard } from "../layers/FeatureCardElement";
import { defineFeatureChoices } from "../layers/FeatureChoicesElement";
import { defineFound } from "../layers/FoundElement";
import { defineLayerItem } from "../layers/LayerItemElement";
import { defineLayerOrder } from "../layers/LayerOrderElement";
import { defineLayersSection } from "../layers/LayersSectionElement";
import { defineMapKey } from "../layers/MapKeyElement";
import { defineSaveFeatures } from "../layers/SaveFeaturesElement";
import { defineTurnOffRow } from "../layers/TurnOffRowElement";
import { definePalette } from "../palette/PaletteElement";
import { defineBasemapPicker } from "../panels/BasemapPicker/BasemapPickerElement";
import { defineExportSection } from "../panels/ExportSection/ExportSectionElement";
import { defineHelpSection } from "../panels/HelpSection/HelpSectionElement";
import { definePinCard } from "../panels/PinSection/PinCardElement";
import { definePinSection } from "../panels/PinSection/PinSectionElement";
import { defineSettingsSection } from "../panels/SettingsSection/SettingsSectionElement";
import { defineShapesSection } from "../panels/ShapesSection/ShapesSectionElement";
import { defineSheetContent } from "../panels/SheetContent/SheetContentElement";
import { defineSheetTakeover } from "../panels/SheetTakeover/SheetTakeoverElement";
import { defineDirectionsPanel } from "../tools/Directions/DirectionsPanelElement";
import { defineDirectionsResult } from "../tools/Directions/DirectionsResultElement";
import { defineDirectionsStops } from "../tools/Directions/DirectionsStopsElement";
import { definePlaceSearch } from "../tools/Directions/PlaceSearchElement";
import { defineDrawToolbar } from "../tools/DrawToolbar/DrawToolbarElement";
import { defineSearchPill } from "../tools/SearchPill/SearchPillElement";
import { defineSegmentedControl } from "../ui/SegmentedControl/SegmentedControlElement";
import { defineSlider } from "../ui/Slider/SliderElement";
import { defineStatusMessage } from "../ui/StatusMessage/StatusMessageElement";
import { defineSwitch } from "../ui/Switch/SwitchElement";
import type { PrivateElementTags } from "./privateElements";

/**
 * Every private element's definition, by its key. The names the elements are
 * defined under (`PrivateElementTags`) take their keys from here, so a new
 * element is one line.
 */
export const ELEMENT_DEFINITIONS = {
  basemap: defineBasemapPicker,
  catalogueStatus: defineCatalogueStatus,
  chrome: defineChrome,
  credits: defineCredits,
  directionsPanel: defineDirectionsPanel,
  directionsResult: defineDirectionsResult,
  directionsStops: defineDirectionsStops,
  dateTime: defineDateTimeControl,
  draw: defineDrawToolbar,
  endStack: defineEndStack,
  export: defineExportSection,
  featureCard: defineFeatureCard,
  featureChoices: defineFeatureChoices,
  found: defineFound,
  help: defineHelpSection,
  layerItem: defineLayerItem,
  layerOrder: defineLayerOrder,
  layersSection: defineLayersSection,
  mapKey: defineMapKey,
  overlays: defineOverlays,
  palette: definePalette,
  pin: definePinSection,
  pinCard: definePinCard,
  placeSearch: definePlaceSearch,
  readout: defineReadout,
  saveFeatures: defineSaveFeatures,
  search: defineSearchPill,
  segmented: defineSegmentedControl,
  settings: defineSettingsSection,
  shapes: defineShapesSection,
  sheet: defineSheet,
  sheetContent: defineSheetContent,
  sheetTakeover: defineSheetTakeover,
  slider: defineSlider,
  status: defineStatusMessage,
  switch: defineSwitch,
  toolBar: defineToolBar,
  turnOffRow: defineTurnOffRow,
} satisfies Record<string, () => string>;

/** Defines the private elements and gives the names they were defined under. */
export function definePrivateElements(): PrivateElementTags {
  return Object.fromEntries(
    Object.entries(ELEMENT_DEFINITIONS).map(([key, define]) => [key, define()]),
  ) as PrivateElementTags;
}
