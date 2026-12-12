// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { privacyPageDom } from "../testing/privacyPageDom";
import { HOST_MESSAGES } from "./hostMessages";

const SETTINGS_PRIVACY_NOTE = HOST_MESSAGES["host.notes.privacy"];
const PIN_LOOKUP_NOTE = HOST_MESSAGES["host.notes.pinLookup"];
const SEARCH_HELP = EN_GB_CATALOGUE["panels.help.searchDescription"];

/** Collapses line wraps and runs of spaces, as the copies wrap differently. */
function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

const policy = collapse(
  readFileSync(resolve(__dirname, "../../../../PRIVACY.md"), "utf8"),
);
const page = collapse((await privacyPageDom()).textContent ?? "");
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
    fact: "a search or an address lookup sent to Nominatim carries this site's address as the referrer",
    pattern: /search or an address lookup[\s\S]{0,160}as the referrer/,
    notes: [],
  },
  {
    fact: "an address lookup sends the pin's position to about 11 m",
    pattern: /11 m/,
    notes: [PIN_LOOKUP_NOTE],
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
    notes: [],
  },
];

describe("the host's privacy notes", () => {
  it("say what the reference site says, word for word", () => {
    expect(PIN_LOOKUP_NOTE).toBe(
      "Sends the pin's position, to about 11 m, and this site's address as the referrer, to OpenStreetMap's Nominatim service.",
    );
    expect(SETTINGS_PRIVACY_NOTE).toBe(
      "No accounts or cookies. Text you type in search goes to Photon (komoot) for suggestions; Search sends it to Nominatim (OpenStreetMap). Tiles and layers come from their providers. Settings stay on this device.",
    );
  });

  it("say at the point of use that typed search text goes out as it is typed", () => {
    expect(SETTINGS_PRIVACY_NOTE).toMatch(
      /Text you type in search goes to Photon \(komoot\) for suggestions; Search sends it to Nominatim/,
    );
  });

  it("say what the routing note sends and to whom", () => {
    const routing = HOST_MESSAGES["host.notes.routing"];
    expect(routing).toMatch(/FOSSGIS[\s\S]*Valhalla/);
    expect(routing).toMatch(/IP address/);
    expect(routing).toMatch(/referrer/);
  });

  it("say in the search help that typed coordinates are not sent", () => {
    expect(SEARCH_HELP).toMatch(/UTM and MGRS/);
    expect(SEARCH_HELP).toMatch(/read on your device, not sent/);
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
});
