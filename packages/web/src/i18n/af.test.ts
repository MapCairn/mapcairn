// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  checkMessageCatalogue,
  coordinateWordsFor,
  createMessageCatalogue,
  describeShapeImport,
  EN_GB_CATALOGUE,
  formatMessage,
  type HostMessageKey,
  hemispheresFor,
  type MessageKey,
  parseCoordinates,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { AF_CATALOGUE } from "../testing/afCatalogue";
import { AF_HOST_MESSAGES } from "./afHost";

const KEYS = Object.keys(EN_GB_CATALOGUE) as MessageKey[];

/** The host keys whose value is the same in both languages, and why that is right. */
const HOST_SAME_AS_ENGLISH: Partial<Record<HostMessageKey, string>> = {
  "layer.earthquakes.control.window.option.week":
    "Week is the Afrikaans word too.",
  "privacy.contact.issuesLink": "The name of a service, kept as published.",
};

/** English with only the host keys, which `AF_HOST_MESSAGES` is checked against. */
const HOST_ENGLISH: Readonly<Record<string, string>> = Object.fromEntries(
  // The record type already makes `AF_HOST_MESSAGES` hold every host key and no other.
  Object.keys(AF_HOST_MESSAGES).map((key) => [
    key,
    EN_GB_CATALOGUE[key as MessageKey],
  ]),
);

describe("the Afrikaans catalogue", () => {
  it("passes the catalogue check against English for the host's own keys, with every allowance used", () => {
    expect(
      checkMessageCatalogue("af", AF_HOST_MESSAGES, HOST_ENGLISH, {
        sameAsEnglish: HOST_SAME_AS_ENGLISH,
      }),
    ).toEqual([]);
  });

  it("speaks to the visitor as jy, never with the formal u", () => {
    const formal = KEYS.filter((key) =>
      /(^|[^\p{L}'])u($|[^\p{L}])/iu.test(AF_CATALOGUE[key]),
    );
    expect(formal).toEqual([]);
  });

  it.each([
    ["English", EN_GB_CATALOGUE],
    ["Afrikaans", AF_CATALOGUE],
  ])(
    "starts the %s map key button's name with the words its chip shows",
    (_language, catalogue) => {
      const names = catalogue["layers.key.toggle"].split("|");
      const chips = catalogue["layers.key.chip"].split("|");
      expect(names.length).toBe(chips.length);
      names.forEach((name, index) => {
        expect(name.startsWith(chips[index] ?? "")).toBe(true);
      });
    },
  );

  it("calls the map key a legende, and leaves sleutel for keyboard keys", () => {
    const mapKeyKeys: MessageKey[] = [
      "layers.key.title",
      "layers.key.toggle",
      "layers.key.chip",
      "layers.key.scrolling",
      "layers.key.nameKey",
      "layers.keyFor",
    ];
    for (const key of mapKeyKeys) {
      expect(AF_CATALOGUE[key], key).toMatch(/[Ll]egende?s?\b/);
      expect(AF_CATALOGUE[key], key).not.toMatch(/sleutel/i);
    }
    expect(AF_CATALOGUE["layers.key.title"]).toBe("Kaartlegende");
    expect(AF_CATALOGUE["layers.key.showing"]).toBe("Wys tans {time}");
    expect(AF_CATALOGUE["layers.time.status"]).toMatch(/^Wys tans \{slot\}\./);
    expect(AF_CATALOGUE["duration.short.hour"]).toBe("{count} uur");
  });

  it("uses one term for each concept, not the variants it once had", () => {
    const variants: Array<[RegExp, string]> = [
      [/soekkassie/i, "soekbalk, for the search box"],
      [/roeteringsdiens/i, "roetediens, for the routing service"],
      [/vervoerwyse/i, "manier van reis, for the way of travelling"],
      [/ongeveer/i, "sowat, for about"],
      [/kaarteël/i, "kaartteël, for a map tile"],
      [/\bwel eël/i, "teël, for a tile"],
      [/kontrole/i, "beheer, for controls"],
      [/netnou/i, "oor 'n oomblik, for in a moment"],
      [/nog vir beelde/i, "nog op beelde, for waiting for imagery"],
      [/\b(in|na) kaartmiddel/i, "the article: in die kaartmiddel"],
      [/\btot kaartmiddel/i, "tot by die kaartmiddel"],
      [/\bParty dele/, "Sommige dele"],
      [/\bZoem \{level\}/, "Zoemvlak {level}"],
      [/Spring na kaart/, "Spring na die kaart"],
      [/\bLys die/, "Wys 'n lys van die"],
    ];
    for (const [pattern, use] of variants) {
      const found = KEYS.filter((key) => pattern.test(AF_CATALOGUE[key]));
      expect(found, `use ${use}`).toEqual([]);
    }
  });

  it("keeps UTC wherever the English says a time is in UTC", () => {
    const dropped = KEYS.filter(
      (key) =>
        EN_GB_CATALOGUE[key].includes("UTC") &&
        !AF_CATALOGUE[key].includes("UTC"),
    );
    expect(dropped).toEqual([]);
  });

  it("writes the unit symbols short, with the figure first and a space between", () => {
    expect(AF_CATALOGUE["units.reading"]).toBe("{number} {symbol}");
    expect([
      AF_CATALOGUE["units.symbol.mile"],
      AF_CATALOGUE["units.symbol.acre"],
      AF_CATALOGUE["units.symbol.squareMile"],
    ]).toEqual(["myl", "akker", "myl²"]);
  });

  it("reads the Afrikaans words for the directions and the degree, minute and second", () => {
    const words = coordinateWordsFor(
      createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE),
    );
    expect(
      parseCoordinates(
        "26 graad 12 minuut 14.8 sekonde suid 28 grade 2 minute 50.3 sekondes oos",
        hemispheresFor(
          createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE),
        ),
        words,
      ),
    ).toEqual({ lat: -26.2041111, lng: 28.0473056 });
  });

  it("writes east as O, for oos, and keeps N, S and W", () => {
    expect([
      AF_CATALOGUE["format.hemisphereNorth"],
      AF_CATALOGUE["format.hemisphereSouth"],
      AF_CATALOGUE["format.hemisphereEast"],
      AF_CATALOGUE["format.hemisphereWest"],
    ]).toEqual(["N", "S", "O", "W"]);
  });

  it("words the KML import in Afrikaans: the refusals, the KMZ advice and the button", () => {
    const afrikaans = createMessageCatalogue(
      "af",
      AF_CATALOGUE,
      EN_GB_CATALOGUE,
    );
    const say = (refusal: "kml-unreadable" | "not-recognised" | "too-deep") =>
      formatMessage(afrikaans, describeShapeImport({ ok: false, refusal }));
    expect(say("kml-unreadable")).toBe(
      "Die KML kon nie gelees word nie, so niks uit die lêer is ingevoer nie.",
    );
    expect(say("not-recognised")).toBe(
      "Hierdie lêer is nie 'n vormlêer nie. Gebruik GeoJSON, GPX, KML, WKT of 'n CSV van hierdie kaart. Pak 'n KMZ uit en gebruik die .kml.",
    );
    expect(say("too-deep")).toContain("KML");
    expect(AF_CATALOGUE["panels.shapes.import"]).toBe(
      "Voer GeoJSON, GPX, KML, CSV of WKT in",
    );
  });
});
