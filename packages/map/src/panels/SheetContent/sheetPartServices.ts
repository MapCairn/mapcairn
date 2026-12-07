// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LanguageCatalogue,
  type LanguageOption,
  resolveLanguage,
} from "@mapcairn/core";
import type { BasemapPartServices } from "../BasemapPicker/basemapPart";
import type { ExportPartServices } from "../ExportSection/exportPart";
import type { HelpPartServices } from "../HelpSection/helpPart";
import type { PinPartServices } from "../PinSection/pinPart";
import type { SettingsPartServices } from "../SettingsSection/settingsPart";

/** The languages of a host that offers none, one object so a render does not make a new one. */
const NO_LANGUAGES: readonly LanguageOption[] = [];

/**
 * The tag a person with no stored choice gets: the first of the browser's
 * languages the host offers, else the host's default. Empty for a host with no
 * languages, which shows no Language field.
 */
export function automaticLanguageOf(
  catalogue: LanguageCatalogue | undefined,
  browserLanguages: readonly string[],
): string {
  if (catalogue === undefined) {
    return "";
  }
  return resolveLanguage(
    null,
    catalogue.languages.map(({ tag }) => tag),
    browserLanguages,
    catalogue.defaultLanguage,
  );
}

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
  /** The tag Automatic resolves to, for the Language field. */
  readonly automaticLanguage: string;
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
      projection: settings.projection,
      setProjection: (projection) => update({ projection }),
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
      automatic: inputs.automaticLanguage,
      languageLoad: inputs.languageLoad,
      direction: inputs.direction,
    },
    export: { map: inputs.map },
  };
}
