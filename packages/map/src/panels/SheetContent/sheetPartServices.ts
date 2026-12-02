// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LanguageOption } from "@mapcairn/core";
import { useContext } from "react";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import {
  useBasemapAvailability,
  useBasemaps,
  useLanguageLoad,
  useLanguages,
  usePreferences,
  useSettings,
  useTheme,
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

/**
 * Reads what the sheet's parts take from the services, in one place, so the
 * parts themselves read no context. Read it inside the services and, for the
 * Save image section to find a map, the map context; outside a map the section
 * is handed none (a test, a guide).
 */
export function useSheetPartServices(): SheetPartServices {
  const catalogue = useBasemaps();
  const { unavailable, clear } = useBasemapAvailability();
  const search = useSearchProvider();
  const clipboard = useClipboard();
  // A port that only stands in would answer and do nothing, so offer nothing
  // that reaches it.
  const canCopy = !useAnyStandIn("clipboard");
  const canLookUp = !useAnyStandIn("search");
  const { finePointer } = usePreferences();
  const { choice, setChoice } = useTheme();
  const { settings, update, persistent } = useSettings();
  const offered = useLanguages()?.languages ?? NO_LANGUAGES;
  const languageLoad = useLanguageLoad();
  const direction = useReadingDirection();
  const map = useContext(MapContext)?.adapter ?? null;
  return {
    basemap: { catalogue, unavailable, clearUnavailable: () => clear() },
    pin: { search, clipboard, canCopy, canLookUp },
    help: { finePointer },
    settings: {
      theme: choice,
      setTheme: setChoice,
      settings,
      update,
      persistent,
      finePointer,
      offered,
      languageLoad,
      direction,
    },
    export: { map },
  };
}
