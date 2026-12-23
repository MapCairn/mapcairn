// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { checkMessageCatalog, EN_US_CATALOG } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { ARABIC_SAMPLE } from "../../e2e/support/arabicSample";
import {
  accent,
  expandedPseudoCatalog,
  mirroredPseudoCatalog,
} from "./pseudoLocale";

const STRUCTURAL = /^(format\.(word|hemisphere)|units\.(symbol|reading))/;

/** The keys a pseudo-locale leaves as English, with the reason the check needs. */
function unchanged(
  pseudo: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(EN_US_CATALOG)
      .filter(([key, value]) => pseudo[key] === value)
      .map(([key]) => [key, "Read back by the app, or has no text to change."]),
  );
}

describe("the generated pseudo-locales", () => {
  it.each([
    ["expanded", expandedPseudoCatalog()],
    ["mirrored", mirroredPseudoCatalog()],
  ])(
    "%s: holds every key, every placeholder and every plural form English does",
    (_name, pseudo) => {
      expect(
        checkMessageCatalog("en", pseudo, EN_US_CATALOG, {
          sameAsEnglish: unchanged(pseudo),
        }),
      ).toEqual([]);
    },
  );

  it("expanded: leaves only the structural keys and text-free values as English", () => {
    const same = Object.keys(unchanged(expandedPseudoCatalog()));
    const expected = Object.entries(EN_US_CATALOG)
      .filter(
        ([key, value]) =>
          STRUCTURAL.test(key) || !/\p{L}/u.test(value.replace(/\{\w+\}/g, "")),
      )
      .map(([key]) => key);
    expect(same.sort()).toEqual(expected.sort());
  });

  it("mirrored: leaves only the structural keys as English", () => {
    const same = Object.keys(unchanged(mirroredPseudoCatalog()));
    const expected = Object.keys(EN_US_CATALOG).filter((key) =>
      STRUCTURAL.test(key),
    );
    expect(same.sort()).toEqual(expected.sort());
  });

  it("expands the text of every prose value by about 40 percent", () => {
    const expanded = expandedPseudoCatalog();
    const letters = (text: string) =>
      text.replace(/\{\w+\}|[^\p{L}]/gu, "").length;
    const english = Object.values(EN_US_CATALOG).map(letters);
    const longer = Object.values(expanded).map(letters);
    const total = (counts: readonly number[]) =>
      counts.reduce((sum, count) => sum + count, 0);
    expect(total(longer) / total(english)).toBeGreaterThan(1.35);
    expect(total(longer) / total(english)).toBeLessThan(1.5);
  });

  it("accents letters and keeps their case", () => {
    expect(accent("Show Map")).toBe("Šĥöŵ Ɱàþ");
    expect(accent("2 km")).toBe("2 ķɱ");
  });

  it("changes each form of a plural and leaves placeholders and the separator", () => {
    const expanded = expandedPseudoCatalog({
      ...EN_US_CATALOG,
      "units.meter": "{count} meter|{count} meters",
    });
    const [one, other] = expanded["units.meter"].split("|");
    expect(one).toMatch(/^\{count\} ɱéţéŕ ƒîļļ$/);
    expect(other).toMatch(/^\{count\} ɱéţéŕš ƒîļļ$/);
  });

  it("changes the text inside each keyed form and keeps the categories and braces", () => {
    const keyed = {
      ...EN_US_CATALOG,
      "units.meter": "one{{count} meter} other{{count} meters}",
    };
    const mirrored = mirroredPseudoCatalog(keyed)["units.meter"];
    expect(mirrored).toBe("one{⁧{count} meter⁩} other{⁧{count} meters⁩}");
    expect(expandedPseudoCatalog(keyed)["units.meter"]).toMatch(
      /^one\{\{count\} ɱéţéŕ ƒîļļ\} other\{\{count\} ɱéţéŕš ƒîļļ\}$/,
    );
  });

  it("wraps a mirrored form in a right-to-left isolate", () => {
    expect(mirroredPseudoCatalog()["layers.title"]).toBe(
      `⁧${EN_US_CATALOG["layers.title"]}⁩`,
    );
  });

  it("reads a value that is a category name as text", () => {
    const odd = { ...EN_US_CATALOG, "layers.title": "other" };
    expect(mirroredPseudoCatalog(odd)["layers.title"]).toBe("⁧other⁩");
  });
});

describe("the Arabic sample", () => {
  it("keeps the placeholders of English and the six plural categories of Arabic in its own keys", () => {
    const own = Object.fromEntries(
      Object.keys(ARABIC_SAMPLE).map((key) => [
        key,
        EN_US_CATALOG[key as keyof typeof EN_US_CATALOG],
      ]),
    ) as typeof EN_US_CATALOG;
    expect(checkMessageCatalog("ar", ARABIC_SAMPLE, own)).toEqual([]);
  });
});
