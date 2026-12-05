// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { privacyPageDom } from "../testing/privacyPageDom";
import { AF_CATALOGUE } from "./af";

const SETTINGS_PRIVACY_NOTE = EN_GB_CATALOGUE["host.notes.privacy"];
const PIN_LOOKUP_NOTE = EN_GB_CATALOGUE["host.notes.pinLookup"];
const AF_NOTES: readonly string[] = [
  AF_CATALOGUE["host.notes.privacy"],
  AF_CATALOGUE["host.notes.pinLookup"],
];

/** Collapses line wraps and runs of spaces, as the copies wrap differently. */
function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

const policy = collapse(
  readFileSync(resolve(__dirname, "../../../../PRIVACY.md"), "utf8"),
);
const page = collapse((await privacyPageDom()).textContent ?? "");
const afPage = collapse(
  (
    await privacyPageDom(
      createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE),
    )
  ).textContent ?? "",
);

/**
 * Facts the in-app notes state that the privacy page and `PRIVACY.md` must
 * state too. The three copies word them differently, so each is a pattern.
 */
const SHARED_FACTS: ReadonlyArray<{
  readonly fact: string;
  readonly pattern: RegExp;
  readonly notes: readonly string[];
}> = [
  {
    fact: "an address lookup goes to Nominatim",
    pattern: /Nominatim/,
    notes: [SETTINGS_PRIVACY_NOTE, PIN_LOOKUP_NOTE],
  },
  {
    fact: "a search and an address lookup send this site's address as the referrer",
    pattern: /referrer|verwyser/,
    notes: [SETTINGS_PRIVACY_NOTE, PIN_LOOKUP_NOTE],
  },
  {
    fact: "an address lookup sends the pin's position to about 11 m",
    pattern: /11 m/,
    notes: [SETTINGS_PRIVACY_NOTE, PIN_LOOKUP_NOTE],
  },
  {
    fact: "the text typed in search is sent to Photon, run by komoot, as it is typed",
    pattern: /Photon[\s\S]*komoot|komoot[\s\S]*Photon/,
    notes: [SETTINGS_PRIVACY_NOTE],
  },
  {
    fact: "the site sets no cookies",
    pattern: /cookies/,
    notes: [SETTINGS_PRIVACY_NOTE],
  },
  {
    fact: "typed coordinates are not sent to the geocoder",
    pattern: /search that reads as coordinates/,
    notes: [SETTINGS_PRIVACY_NOTE],
  },
];

describe("the host's privacy notes", () => {
  it("say what the reference site has always said, word for word", () => {
    expect(PIN_LOOKUP_NOTE).toBe(
      "Sends the pin's position, to about 11 m, and this site's address as the referrer, to OpenStreetMap's Nominatim service.",
    );
    expect(SETTINGS_PRIVACY_NOTE).toBe(
      "MapCairn has no accounts, sets no cookies and counts page views without tracking you. Map tiles for the area on screen come from the map provider you choose. As you type in search, the text goes to komoot's Photon service for suggestions. Enter or Search sends it to OpenStreetMap's Nominatim service, and Look up address sends a pin's position, to about 11 m, there too, both with this site's address as the referrer. A search that reads as coordinates is sent to neither. Data layers contact their providers only while on. Your settings stay on this device.",
    );
  });

  it.each(SHARED_FACTS)(
    "agree with the privacy page and PRIVACY.md that $fact",
    ({ pattern, notes }) => {
      for (const note of notes) {
        expect(note).toMatch(pattern);
      }
      expect(page).toMatch(pattern);
      expect(policy).toMatch(pattern);
    },
  );

  it("state the same facts in Afrikaans, and so does the Afrikaans privacy page", () => {
    const [privacy, pinLookup] = AF_NOTES;
    for (const pattern of [
      /Nominatim/,
      /Photon[\s\S]*komoot|komoot[\s\S]*Photon/,
      /koekies/,
      /11 m/,
      /koördinate/,
    ]) {
      expect(afPage).toMatch(pattern);
    }
    expect(privacy).toMatch(/Nominatim/);
    expect(privacy).toMatch(/Photon[\s\S]*komoot|komoot[\s\S]*Photon/);
    expect(privacy).toMatch(/koekies/);
    expect(privacy).toMatch(/11 m/);
    expect(privacy).toMatch(/koördinate/);
    expect(pinLookup).toMatch(/Nominatim/);
    expect(pinLookup).toMatch(/11 m/);
    expect(AF_CATALOGUE["host.notes.routing"]).toMatch(
      /Valhalla[\s\S]*FOSSGIS/,
    );
    expect(AF_CATALOGUE["host.notes.routing"]).toMatch(/IP-adres/);
    expect(AF_CATALOGUE["host.notes.routing"]).toMatch(/as die verwyser/);
  });
});
