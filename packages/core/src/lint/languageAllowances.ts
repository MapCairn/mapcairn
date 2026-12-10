// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SdkMessageKey } from "../messages/languagePack";

/**
 * How much longer than English a value may be: this share of the English
 * length plus a few characters. The interface text is short by rule, and a
 * translation that runs far over probably says more than the English does.
 */
export const LONGER_SHARE = 1.5;

/** The characters added to the share, so a short English value is not held to a fraction of a word. */
export const LONGER_SLACK = 8;

/**
 * Keys whose value in a language may be longer than {@link LONGER_SHARE} of
 * English plus {@link LONGER_SLACK}, with the reason, by language tag. The
 * test fails on an entry whose value is within the limit. Afrikaans needs none.
 */
export const LONGER_THAN_ENGLISH: Readonly<
  Record<string, Partial<Record<SdkMessageKey, string>>>
> = {};

/** A rule that holds for every value of one language and no other, such as a register or a typographic habit. */
export interface ValueRule {
  /** What the rule asks, in a phrase a failing test can show. */
  readonly description: string;
  /** Whether a value breaks the rule. */
  readonly breaks: (value: string) => boolean;
}

/**
 * The rules of one language, by tag, which `languagePacks.test.ts` holds each
 * of its values to: Afrikaans speaks as "jy", and a later language adds its
 * own (French puts a no-break space before `:`, `;`, `?` and `!`).
 */
export const LANGUAGE_RULES: Readonly<Record<string, readonly ValueRule[]>> = {
  af: [
    {
      description: 'speaks to the visitor as "jy", never with the formal "u"',
      breaks: (value) => /(^|[^\p{L}'])u($|[^\p{L}])/iu.test(value),
    },
  ],
};

/**
 * Keys whose value in a language may match English, with the reason, by
 * language tag. `languagePacks.test.ts` passes each list to the catalogue
 * check, which fails on an entry that no longer applies.
 */
export const SAME_AS_ENGLISH: Readonly<
  Record<string, Partial<Record<SdkMessageKey, string>>>
> = {
  af: {
    "common.followedBy": "Only placeholders and a space.",
    "common.commaJoined": "Only placeholders and a comma.",
    "common.dotJoined": "Only placeholders and a middle dot.",
    "format.hemisphereNorth": "The letter N is the same in Afrikaans.",
    "format.hemisphereSouth": "The letter S is the same in Afrikaans.",
    "format.hemisphereWest": "The letter W is the same in Afrikaans.",
    "tools.draw.circleGroup": "The word radius is the same in Afrikaans.",
    "units.symbol.metre": "The symbol m is the same in Afrikaans.",
    "units.symbol.kilometre": "The symbol km is the same in Afrikaans.",
    "units.symbol.foot": "The symbol ft is the same in Afrikaans.",
    "units.symbol.squareMetre": "The symbol m² is the same in Afrikaans.",
    "units.symbol.hectare": "The symbol ha is the same in Afrikaans.",
    "units.symbol.squareKilometre": "The symbol km² is the same in Afrikaans.",
    "units.symbol.squareFoot": "The symbol ft² is the same in Afrikaans.",
    "units.reading": "Only placeholders and a space.",
    "format.day": "Only a placeholder.",
    "format.utcTime":
      "A time and the UTC abbreviation, which stays as written.",
    "announce.layerStatus": "Only placeholders and a colon.",
    "announce.coordinateResult": "Only placeholders and a comma.",
    "draw.measure.radiusAndArea":
      "Radius is the Afrikaans word too; the rest is placeholders and a middle dot.",
    "draw.import.refusalWithDetail": "Only placeholders and a space.",
    "common.itemCount":
      "Item and items are spelled the same in both languages.",
    "chrome.readout.zoomShort": "The symbol z for the zoom level.",
    "duration.short.day": "The unit symbol d.",
    "duration.short.minute":
      "The unit abbreviation min is the same in Afrikaans.",
    "directions.stop": "Stop is the Afrikaans word too.",
    "tools.directions.stopPrefix": "Stop is the Afrikaans word too.",
    "basemap.bright.name": "The name of a map style, kept as published.",
    "basemap.liberty.name": "The name of a map style, kept as published.",
    "basemap.colorful.name": "The name of a map style, kept as published.",
    "basemap.fiord.name": "The name of a map style, kept as published.",
    "basemap.positron.name": "The name of a map style, kept as published.",
    "keyHelp.keys.p": "The label on the P key.",
    "keyHelp.keys.i": "The label on the I key.",
    "keyHelp.keys.escape": "The label on the Escape key.",
    "keyHelp.keys.enter": "The label on the Enter key.",
    "keyHelp.keys.paletteCtrl": "The labels on the Ctrl and K keys.",
    "keyHelp.keys.paletteMeta": "The labels on the Command and K keys.",
    "host.map.keyInstruction": "Only placeholders and punctuation.",
    "host.map.named": "Only placeholders and brackets.",
    "host.map.announcement": "Only placeholders and a colon.",
  },
};
