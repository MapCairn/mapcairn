// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LanguageOption } from "@mapcairn/core";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import {
  useBasemapAvailability,
  useBasemaps,
  useLanguageLoad,
  useLanguages,
  usePreferences,
  useSettings,
} from "../../services";
import { useClipboard, useSearchProvider } from "../../services/hooks";
import { useAnyStandIn } from "../../services/standIns";
import type { BasemapPartServices } from "../BasemapPicker/basemapPart";
import type { ExportPartServices } from "../ExportSection/exportPart";
import type { HelpPartServices } from "../HelpSection/helpPart";
import type { PinPartServices } from "../PinSection/pinPart";
import type { SettingsPartServices } from "../SettingsSection/settingsPart";

/** The languages of a host that offers none, one object so a render does not make a new one. */
const NO_LANGUAGES: readonly LanguageOption[] = [];

/** What the sheet's parts take from the services, the device and the map, for each part. */
export interface SheetPartServices {
  readonly basemap: BasemapPartServices;
  readonly pin: PinPartServices;
  readonly help: HelpPartServices;
  readonly settings: SettingsPartServices;
  readonly export: ExportPartServices;
}

/** What {@link sheetPartServicesOf} works the sheet's parts out from. */
export interface SheetPartInputs {
  readonly map: ExportPartServices["map"];
  readonly catalogue: BasemapPartServices["catalogue"];
  readonly unavailable: BasemapPartServices["unavailable"];
  readonly clearUnavailable: () => void;
  readonly search: PinPartServices["search"];
  readonly clipboard: PinPartServices["clipboard"];
  /** Whether the clipboard port only stands in for one. */
  readonly clipboardIsStandIn: boolean;
  /** Whether the search port only stands in for one. */
  readonly searchIsStandIn: boolean;
  readonly finePointer: boolean;
  readonly settings: SettingsPartServices["settings"];
  readonly update: SettingsPartServices["update"];
  readonly persistent: boolean;
  /** The languages the host offers, or undefined for none. */
  readonly languages: readonly LanguageOption[] | undefined;
  readonly languageLoad: SettingsPartServices["languageLoad"];
  readonly direction: SettingsPartServices["direction"];
}

/**
 * Works out what the sheet's parts take from the services, the device and the
 * map, for each part. A port that only stands in would answer and do nothing,
 * so nothing that reaches it is offered.
 */
export function sheetPartServicesOf(
  inputs: SheetPartInputs,
): SheetPartServices {
  const { settings, update, finePointer } = inputs;
  return {
    basemap: {
      catalogue: inputs.catalogue,
      unavailable: inputs.unavailable,
      clearUnavailable: inputs.clearUnavailable,
    },
    pin: {
      search: inputs.search,
      clipboard: inputs.clipboard,
      canCopy: !inputs.clipboardIsStandIn,
      canLookUp: !inputs.searchIsStandIn,
    },
    help: { finePointer },
    settings: {
      theme: settings.theme,
      setTheme: (choice) => update({ theme: choice }),
      settings,
      update,
      persistent: inputs.persistent,
      finePointer,
      offered: inputs.languages ?? NO_LANGUAGES,
      languageLoad: inputs.languageLoad,
      direction: inputs.direction,
    },
    export: { map: inputs.map },
  };
}

/**
 * Reads what the sheet's parts take from the services, in one place, so the
 * parts themselves read no context. Read it inside the services. `map` is the
 * engine the Save image section saves, or null before there is one (or outside
 * a map: a test, a guide).
 */
export function useSheetPartServices(
  map: ExportPartServices["map"],
): SheetPartServices {
  const { unavailable, clear } = useBasemapAvailability();
  const { settings, update, persistent } = useSettings();
  return sheetPartServicesOf({
    map,
    catalogue: useBasemaps(),
    unavailable,
    clearUnavailable: () => clear(),
    search: useSearchProvider(),
    clipboard: useClipboard(),
    clipboardIsStandIn: useAnyStandIn("clipboard"),
    searchIsStandIn: useAnyStandIn("search"),
    finePointer: usePreferences().finePointer,
    settings,
    update,
    persistent,
    languages: useLanguages()?.languages,
    languageLoad: useLanguageLoad(),
    direction: useReadingDirection(),
  });
}
