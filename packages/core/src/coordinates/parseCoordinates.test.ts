// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { cpuMillis } from "../propertyTesting/cpuMillis";
import {
  MAX_COORDINATE_TEXT_LENGTH,
  parseCoordinates,
} from "./parseCoordinates";

const JOHANNESBURG = { lat: -26.2041, lng: 28.0473 };
const JOHANNESBURG_DECIMAL_SOUTH = { lat: -26.2041, lng: 28.0473 };
const JOHANNESBURG_DMS = { lat: -26.2041111, lng: 28.0473056 };

describe("parseCoordinates", () => {
  describe("decimal degrees", () => {
    it.each([
      ["-26.2041, 28.0473", JOHANNESBURG],
      ["-26.2041,28.0473", JOHANNESBURG],
      ["-26.2041 28.0473", JOHANNESBURG],
      ["  -26.2041 ,  28.0473  ", JOHANNESBURG],
      ["-26.2041; 28.0473", JOHANNESBURG],
      ["-26.2041\t28.0473", JOHANNESBURG],
      ["-26.2041° 28.0473°", JOHANNESBURG],
      ["-26.2041 degrees, 28.0473 degrees", JOHANNESBURG],
      ["+26.2041, +28.0473", { lat: 26.2041, lng: 28.0473 }],
      ["−26.2041, 28.0473", JOHANNESBURG],
      ["-26.0, 28.0", { lat: -26, lng: 28 }],
      ["26.2 28.1", { lat: 26.2, lng: 28.1 }],
      ["0.0 0.0", { lat: 0, lng: 0 }],
      ["-0.0, -0.0", { lat: 0, lng: 0 }],
      ["–26.2041, 28.0473", JOHANNESBURG],
      ["26.2041 –28.0473", { lat: 26.2041, lng: -28.0473 }],
      ["51.5, -0.12", { lat: 51.5, lng: -0.12 }],
      [".5 .25", { lat: 0.5, lng: 0.25 }],
      ["90.0, 180.0", { lat: 90, lng: 180 }],
      ["-90.0, -180.0", { lat: -90, lng: -180 }],
      ["-26.2041,-28.0473", { lat: -26.2041, lng: -28.0473 }],
      ["-26° -28°", { lat: -26, lng: -28 }],
      ["26°-28°", { lat: 26, lng: -28 }],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it("keeps the sign of a value that is not zero", () => {
      expect(parseCoordinates("-0.0000001 0.0")).toEqual({
        lat: -0.0000001,
        lng: 0,
      });
    });

    it("rounds to a centimeter so floating point noise does not show", () => {
      expect(parseCoordinates("-26.123456789 28.987654321")).toEqual({
        lat: -26.1234568,
        lng: 28.9876543,
      });
    });

    it("reads the first value as latitude and never swaps a pair", () => {
      expect(parseCoordinates("28.0473, -26.2041")).toEqual({
        lat: 28.0473,
        lng: -26.2041,
      });
      expect(parseCoordinates("120, 45")).toBeNull();
    });
  });

  describe("hemisphere letters", () => {
    it.each([
      ["26.2041S 28.0473E", JOHANNESBURG],
      ["26.2041 S 28.0473 E", JOHANNESBURG],
      ["26.2041° S, 28.0473° E", JOHANNESBURG],
      ["26.2041°S,28.0473°E", JOHANNESBURG],
      ["S26.2041 E28.0473", JOHANNESBURG],
      ["S 26.2041, E 28.0473", JOHANNESBURG],
      ["S26.2041° E28.0473°", JOHANNESBURG],
      ["s26.2041 e28.0473", JOHANNESBURG],
      ["26.2041s 28.0473e", JOHANNESBURG],
      ["26.2041 south, 28.0473 east", JOHANNESBURG],
      ["South 26.2041 East 28.0473", JOHANNESBURG],
      ["N 26.2041 W 28.0473", { lat: 26.2041, lng: -28.0473 }],
      ["26.2041 N 28.0473 W", { lat: 26.2041, lng: -28.0473 }],
      ["N26.2041 W28.0473", { lat: 26.2041, lng: -28.0473 }],
      ["51.5N 0.12W", { lat: 51.5, lng: -0.12 }],
      ["26.0S 28.0E", { lat: -26, lng: 28 }],
      ["26°S 28°E", { lat: -26, lng: 28 }],
      ["90.0N 180.0E", { lat: 90, lng: 180 }],
      ["90.0S 180.0W", { lat: -90, lng: -180 }],
      ["0.0N 0.0E", { lat: 0, lng: 0 }],
      ["0.0S 0.0W", { lat: 0, lng: 0 }],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it("lets the letters put longitude first", () => {
      expect(parseCoordinates("28.0473E 26.2041S")).toEqual(JOHANNESBURG);
      expect(parseCoordinates("E28.0473 S26.2041")).toEqual(JOHANNESBURG);
      expect(parseCoordinates("28.0473 E, 26.2041 S")).toEqual(JOHANNESBURG);
    });

    it("gives the other value the other axis when only one has a letter", () => {
      expect(parseCoordinates("26.2041 S, 28.0473")).toEqual(JOHANNESBURG);
      expect(parseCoordinates("-26.2041, 28.0473 E")).toEqual(JOHANNESBURG);
      expect(parseCoordinates("28.0473 E, 26.2041")).toEqual({
        lat: 26.2041,
        lng: 28.0473,
      });
      expect(parseCoordinates("28.0473, 26.2041 N")).toEqual({
        lat: 26.2041,
        lng: 28.0473,
      });
    });

    it.each([
      "26.2041N 28.0473S",
      "26.2041E 28.0473W",
      "26.2041S 28.0473S",
      "-26.2041S 28.0473E",
      "26.2041 28.0473S E",
      "S26.2041S 28.0473E",
      "S26.2041 N28.0473",
      "N S 26 28",
      "S 28.0473E",
      "S E",
      "N",
    ])("refuses %j", (text) => {
      expect(parseCoordinates(text)).toBeNull();
    });
  });

  describe("degrees, minutes and seconds", () => {
    it.each([
      [`26°12'14.8"S 28°02'50.3"E`, JOHANNESBURG_DMS],
      [`26° 12' 14.8" S, 28° 2' 50.3" E`, JOHANNESBURG_DMS],
      [`S26°12'14.8" E28°02'50.3"`, JOHANNESBURG_DMS],
      [`26º12′14.8″S 28º02′50.3″E`, JOHANNESBURG_DMS],
      [`26˚12’14.8”S 28˚02’50.3”E`, JOHANNESBURG_DMS],
      [`26°12'14.8''S 28°02'50.3''E`, JOHANNESBURG_DMS],
      [`26°12'14.8"S,28°02'50.3"E`, JOHANNESBURG_DMS],
      [`-26°12'14.8" 28°02'50.3"`, JOHANNESBURG_DMS],
      [
        "26 degrees 12 minutes 14.8 seconds south, 28 degrees 2 minutes 50.3 seconds east",
        JOHANNESBURG_DMS,
      ],
      ["26 deg 12 min 14.8 sec S 28 deg 2 min 50.3 sec E", JOHANNESBURG_DMS],
      [`26°12.2468'S 28°2.8383'E`, { lat: -26.2041133, lng: 28.047305 }],
      [`26°12'S 28°3'E`, { lat: -26.2, lng: 28.05 }],
      [`26°S 28°E`, { lat: -26, lng: 28 }],
      [`26°30'N 28°0'0"E`, { lat: 26.5, lng: 28 }],
      [`0°30'S 0°0'0"E`, { lat: -0.5, lng: 0 }],
      [`-0°30' 0°30'`, { lat: -0.5, lng: 0.5 }],
      [`90°0'0"N 180°0'0"E`, { lat: 90, lng: 180 }],
      [`89°59'59.9999"S 179°59'59.9999"W`, { lat: -90, lng: -180 }],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it.each([
      `26°60'0"S 28°0'0"E`,
      `26°12'60"S 28°0'0"E`,
      `26°12.5'30"S 28°0'0"E`,
      `26.5°12'S 28°0'0"E`,
      `26.5°12'14"S 28°0'0"E`,
      `26°14.8"S 28°0'0"E`,
      `26°12''14.8''S 28°0'0"E`,
      `90°0'1"N 28°0'0"E`,
      `26°0'0"S 180°0'1"E`,
      `26°12'14.8"S 28°02'50.3"E 5`,
      `26'12"S 28°E`,
      `26°°S 28°E`,
      `26°12'14.8"'S 28°E`,
      `26°12'14.8"15"S 28°E`,
      `26° 12'`,
      `°12' 14"`,
    ])("refuses %j", (text) => {
      expect(parseCoordinates(text)).toBeNull();
    });
  });

  describe("a leading word", () => {
    it.each([
      ["Coordinates -26.2041, 28.0473", JOHANNESBURG],
      ["coordinates 26.2041° S, 28.0473° E", JOHANNESBURG],
      ["Coordinates 26.20410° S, 28.04730° E", JOHANNESBURG],
      ["coords -26.2041, 28.0473", JOHANNESBURG],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it("allows the word only once and only at the start", () => {
      expect(parseCoordinates("coordinates coordinates 1 2")).toBeNull();
      expect(parseCoordinates("1 coordinates 2")).toBeNull();
      expect(parseCoordinates("1 2 coordinates")).toBeNull();
      expect(parseCoordinates("coordinates")).toBeNull();
    });
  });

  describe("digits, signs and separators from other scripts", () => {
    it.each([
      ["２６.２ ２８.０", { lat: 26.2, lng: 28 }],
      ["٢٦.٢ ٢٨.٠", { lat: 26.2, lng: 28 }],
      ["٢٦٫٢ ٢٨٫٠", { lat: 26.2, lng: 28 }],
      ["۲۶.۲ ۲۸.۰", { lat: 26.2, lng: 28 }],
      ["२६.२ २८.०", { lat: 26.2, lng: 28 }],
      ["২৬.২ ২৮.০", { lat: 26.2, lng: 28 }],
      ["๒๖.๒ ๒๘.๐", { lat: 26.2, lng: 28 }],
      ["𝟐𝟔.𝟐 𝟐𝟖.𝟎", { lat: 26.2, lng: 28 }],
      ["26.2 ٢٨.٠", { lat: 26.2, lng: 28 }],
      ["\u221226.2, 28.0", { lat: -26.2, lng: 28 }],
      ["\u200E\u221226.2\u200E 28.0", { lat: -26.2, lng: 28 }],
      ["\u061C\u221226.2 28.0\u200F", { lat: -26.2, lng: 28 }],
      ["\uFF0D26.2 28.0", { lat: -26.2, lng: 28 }],
      ["\uFE6326.2 28.0", { lat: -26.2, lng: 28 }],
      ["\u201026.2 \u201228.0", { lat: -26.2, lng: -28 }],
      ["\uFF0B26.2 \uFF0B28.0", { lat: 26.2, lng: 28 }],
      ["26.2\u060C 28.0", { lat: 26.2, lng: 28 }],
      ["٢٦٫٢،٢٨٫٠", { lat: 26.2, lng: 28 }],
      ["26.2\u061B 28.0", { lat: 26.2, lng: 28 }],
      ["２６．２，２８．０", { lat: 26.2, lng: 28 }],
      ["26.2\u202F28.0", { lat: 26.2, lng: 28 }],
      ["26.2\u066C28.0", { lat: 26.2, lng: 28 }],
      ["٢٦٫٢°\u00A0٢٨٫٠°", { lat: 26.2, lng: 28 }],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it("still refuses a minus sign that touches a number before it", () => {
      expect(parseCoordinates("\u221226.2\u221228.1")).toBeNull();
      expect(parseCoordinates("١٢\u2212١٤")).toBeNull();
    });

    it("reads every decimal digit of the Unicode digit sets", () => {
      const digits = Array.from({ length: 0x10ffff }, (_, point) => point)
        .filter((point) => /^\p{Nd}$/u.test(String.fromCodePoint(point)))
        .map((point) => String.fromCodePoint(point));
      const failures = digits.filter((digit, index) => {
        const expected = index % 10;
        return (
          parseCoordinates(`${digit}.${digit} 1.5`)?.lat !==
          Number(`${expected}.${expected}`)
        );
      });
      expect(digits.length).toBeGreaterThan(600);
      expect(failures).toEqual([]);
    });
  });

  describe("decimal commas", () => {
    it.each([
      ["26,2; 28,3", { lat: 26.2, lng: 28.3 }],
      ["-26,2041;28,0473", JOHANNESBURG],
      ["26,2 28,3", { lat: 26.2, lng: 28.3 }],
      ["1,5 2,5", { lat: 1.5, lng: 2.5 }],
      ["1,234 5,678", { lat: 1.234, lng: 5.678 }],
      ["-26,2041 28,0473", JOHANNESBURG],
      ["26,2041° S 28,0473° E", JOHANNESBURG_DECIMAL_SOUTH],
      ["26°30,5' S; 28°3,3' E", { lat: -26.5083333, lng: 28.055 }],
      ["26°12,5' S; 28°2,5' E", { lat: -26.2083333, lng: 28.0416667 }],
      ["٢٦٫٢ ٢٨٫٣", { lat: 26.2, lng: 28.3 }],
      ["٢٦,٢ ٢٨,٣", { lat: 26.2, lng: 28.3 }],
    ])("reads %j", (text, expected) => {
      expect(parseCoordinates(text)).toEqual(expected);
    });

    it.each([
      "26,28",
      "1,234",
      "26,5",
      "26,5, 28,3",
      "26,5 28.3",
      "26,5 28",
      "26.5 28,3",
      "1,2,3 4,5",
      "26,5;; 28,3",
      "26,5; 28,3; 1,2",
      "26,5,; 28,3",
      "26,5; 28.25",
      "26.5,28",
      "26.2041,28",
      "-26.5,28",
      "S26.5,28",
      "26.5,180",
      "1.5,2",
      "26,5.28",
      "26.5,28 E",
      "10.5,1234",
      "1.5.2 3.5",
      "26°30,5' S 28°3,3' E",
    ])("refuses %j", (text) => {
      expect(parseCoordinates(text)).toBeNull();
    });

    it("keeps reading a comma between points as a separator", () => {
      expect(parseCoordinates("26.5,28.3")).toEqual({ lat: 26.5, lng: 28.3 });
    });
  });

  describe("hostile input in other scripts", () => {
    it("stays linear on text made of one repeated unit", () => {
      const unit = "٢,";
      const text = unit.repeat(MAX_COORDINATE_TEXT_LENGTH / unit.length);
      const used = cpuMillis(() => {
        for (let round = 0; round < 200; round += 1) {
          parseCoordinates(text);
          parseCoordinates(`${text}x`);
        }
      });
      expect(used).toBeLessThan(10_000);
    });

    it("refuses text over the cap even when it is all digits of another script", () => {
      const text = "٢".repeat(MAX_COORDINATE_TEXT_LENGTH + 1);
      expect(parseCoordinates(text)).toBeNull();
    });

    it("counts the cap in the text as given, not as normalized", () => {
      const pair = `${"٢".repeat(55)}.٥ ٢٨.٠`;
      expect(pair.length).toBeLessThan(MAX_COORDINATE_TEXT_LENGTH);
      expect(parseCoordinates(`${pair}${" ".repeat(60)}`)).toBeNull();
    });

    it("refuses unpaired surrogates and unknown characters", () => {
      expect(parseCoordinates("26.2 \uD800 28.0")).toBeNull();
      expect(parseCoordinates("26.2 ☃ 28.0")).toBeNull();
    });
  });

  describe("what is not a coordinate pair", () => {
    it.each([
      "",
      "   ",
      "26",
      "2196",
      "-26.2041",
      "26.2041S",
      "12 Main Street",
      "Cape Town",
      "Johannesburg 2000",
      "2000 Johannesburg",
      "26 28 30",
      "12 34",
      "3 4",
      "+27 82",
      "E1 6",
      "S1 4",
      "N3 E1",
      "26,28",
      "-26, 28",
      "26S 28E",
      "90N 180E",
      "0 0",
      "26.2 28",
      "26 28.1",
      "5. 6.",
      "26.2041° 28",
      "02-123",
      "00-001",
      "12-34",
      "44-100",
      "12-14",
      "12–14",
      "12−14",
      "26.2-28.1",
      "26.2–28.1",
      "26.2041-28.0473",
      "1.5.-2.5",
      "-26.2041, 28.0473, 1500",
      "1, 2, 3, 4",
      "2196 2000",
      "91, 0",
      "-91, 0",
      "0, 181",
      "0, -181",
      "91S 0E",
      "0N 181E",
      "1.2.3 4",
      "1..2 3",
      "- 26 28",
      "--26 28",
      "26 - 28",
      "26 +",
      "NaN, 5",
      "Infinity 5",
      "1e2 5",
      "0x10 5",
      "26,,28",
      "26;,28",
      ",26 28",
      "26 28,",
      "26°, S 28°E",
      "(26, 28)",
      "26 28 !",
      "26\u0000 28",
      "١٢ ٣٤",
    ])("refuses %j", (text) => {
      expect(parseCoordinates(text)).toBeNull();
    });
  });

  describe("hostile input", () => {
    it("refuses text longer than the limit", () => {
      expect(
        parseCoordinates(`1 ${"2".repeat(MAX_COORDINATE_TEXT_LENGTH)}`),
      ).toBeNull();
      expect(
        parseCoordinates("1.5 2.5".padEnd(MAX_COORDINATE_TEXT_LENGTH + 1)),
      ).toBeNull();
    });

    it("accepts text exactly at the limit", () => {
      const text = "1.5 2.5".padEnd(MAX_COORDINATE_TEXT_LENGTH);
      expect(text.length).toBe(MAX_COORDINATE_TEXT_LENGTH);
      expect(parseCoordinates(text)).toEqual({ lat: 1.5, lng: 2.5 });
    });

    it("answers a megabyte of text at once", () => {
      const used = cpuMillis(() => {
        for (const unit of ["1,", `°'"`, " ", "S", "9", "-", "1°"]) {
          expect(
            parseCoordinates(unit.repeat(1_000_000 / unit.length)),
          ).toBeNull();
        }
      });
      expect(used).toBeLessThan(250);
    });

    it("stays fast on the longest text the limit allows", () => {
      const used = cpuMillis(() => {
        for (const unit of [
          "1,",
          `°'"`,
          " ",
          "S",
          "9",
          "-",
          "1°",
          "1 S ",
          "1.5 ",
        ]) {
          const text = unit
            .repeat(MAX_COORDINATE_TEXT_LENGTH)
            .slice(0, MAX_COORDINATE_TEXT_LENGTH);
          expect(text).toHaveLength(MAX_COORDINATE_TEXT_LENGTH);
          parseCoordinates(text);
        }
      });
      expect(used).toBeLessThan(100);
    });
  });
});

describe("parseCoordinates with a language's hemisphere letters", () => {
  const afrikaans = { north: "N", south: "S", east: "O", west: "W" };

  it("reads the letters of the language in use", () => {
    expect(parseCoordinates("26.2041° S, 28.0473° O", afrikaans)).toEqual({
      lat: -26.2041,
      lng: 28.0473,
    });
    expect(parseCoordinates("o 28.0473°, s 26.2041°", afrikaans)).toEqual({
      lat: -26.2041,
      lng: 28.0473,
    });
  });

  it("keeps reading N, S, E and W whatever the language", () => {
    expect(parseCoordinates("26.2041° S, 28.0473° E", afrikaans)).toEqual({
      lat: -26.2041,
      lng: 28.0473,
    });
  });

  it("does not read a language's letter without being given it", () => {
    expect(parseCoordinates("26.2041° S, 28.0473° O")).toBeNull();
  });

  it("lets an English word keep its meaning over a clashing letter", () => {
    const clashing = { north: "S", south: "N", east: "W", west: "E" };
    expect(parseCoordinates("26.2041° S, 28.0473° E", clashing)).toEqual({
      lat: -26.2041,
      lng: 28.0473,
    });
  });

  it("reads a letter that is not ASCII", () => {
    const accented = { north: "N", south: "Z", east: "Ö", west: "W" };
    expect(parseCoordinates("26.2041° Z, 28.0473° Ö", accented)).toEqual({
      lat: -26.2041,
      lng: 28.0473,
    });
  });
});

describe("parseCoordinates with a language's words", () => {
  const HEMISPHERES = { north: "N", south: "S", east: "O", west: "W" };
  const WORDS = {
    north: "noord",
    south: "suid",
    east: "oos",
    west: "wes",
    degree: "graad grade",
    minute: "minuut minute",
    second: "sekonde sekondes",
  };

  it.each([
    ["26.2041 suid, 28.0473 oos", JOHANNESBURG],
    ["26.2041 Suid 28.0473 Oos", JOHANNESBURG],
    ["noord 26.2041, wes 28.0473", { lat: 26.2041, lng: -28.0473 }],
    ["-26.2041 grade, 28.0473 graad", JOHANNESBURG],
    [
      "26 graad 12 minuut 14.8 sekonde S 28 grade 2 minute 50.3 sekondes O",
      JOHANNESBURG_DMS,
    ],
  ])("reads %j", (text, position) => {
    expect(parseCoordinates(text, HEMISPHERES, WORDS)).toEqual(position);
  });

  it.each([
    "26.2041 suid, 28.0473 oos",
    "26 graad 12 minuut S 28 graad 2 minute O",
  ])("refuses %j without the words", (text) => {
    expect(parseCoordinates(text, HEMISPHERES)).toBeNull();
    expect(parseCoordinates(text)).toBeNull();
  });

  it("keeps the English words and letters when words are given", () => {
    expect(
      parseCoordinates("26.2041 south, 28.0473 east", HEMISPHERES, WORDS),
    ).toEqual(JOHANNESBURG);
    expect(
      parseCoordinates(
        "26 degrees 12 minutes S 28 degrees 2 minutes O",
        HEMISPHERES,
        WORDS,
      ),
    ).toEqual({ lat: -26.2, lng: 28.0333333 });
  });

  it("lets an English word keep its meaning if a language's word clashes", () => {
    const clashing = { ...WORDS, east: "north", north: "east" };
    expect(
      parseCoordinates("26.2041 north 28.0473 west", HEMISPHERES, clashing),
    ).toEqual({ lat: 26.2041, lng: -28.0473 });
  });

  it("ignores blank words and extra white space in a value", () => {
    const sparse = { ...WORDS, degree: "  ", south: "  suid   " };
    expect(
      parseCoordinates("26.2041 suid, 28.0473 oos", HEMISPHERES, sparse),
    ).toEqual(JOHANNESBURG);
  });

  it("reads a language's words with no hemisphere letters given", () => {
    expect(
      parseCoordinates("26.2041 suid, 28.0473 oos", undefined, WORDS),
    ).toEqual(JOHANNESBURG);
  });

  it("takes the last listed meaning when a word is given two, and keeps the English one over both", () => {
    const twice = { ...WORDS, east: "oos wes", west: "wes" };
    expect(
      parseCoordinates("26.2041 suid, 28.0473 wes", HEMISPHERES, twice),
    ).toEqual({ lat: -26.2041, lng: -28.0473 });
  });

  it.each(["constructor", "toString", "hasOwnProperty"])(
    "never reads the object property %s as a word, typed or given",
    (word) => {
      expect(
        parseCoordinates(`26.2041 ${word}`, HEMISPHERES, WORDS),
      ).toBeNull();
      expect(
        parseCoordinates(`26.2041 ${word}, 28.0473 E`, HEMISPHERES, WORDS),
      ).toBeNull();
      const given = { ...WORDS, north: word };
      expect(
        parseCoordinates(`26.2041 ${word}, 28.0473 E`, HEMISPHERES, given),
      ).toEqual({ lat: 26.2041, lng: 28.0473 });
      expect(
        parseCoordinates("26.2041 S, 28.0473 E", undefined, given),
      ).toEqual({
        lat: -26.2041,
        lng: 28.0473,
      });
    },
  );

  it("takes __proto__ as a catalog word without changing any object", () => {
    const hostile = { ...WORDS, north: "__proto__" };
    expect(
      parseCoordinates("26.2041 S, 28.0473 E", HEMISPHERES, hostile),
    ).toEqual(JOHANNESBURG);
    expect(({} as Record<string, unknown>).north).toBeUndefined();
  });

  it("reads the coordinate words of a language given as data", () => {
    expect(
      parseCoordinates(
        "26.2041 grade suid, 28.0473 graad oos",
        HEMISPHERES,
        WORDS,
      ),
    ).toEqual({ lat: -26.2041, lng: 28.0473 });
  });

  it("matches a word however its accents are written", () => {
    const composed = { ...WORDS, east: "oós", south: "súid" };
    const decomposed = { ...WORDS, east: "oo\u0301s", south: "su\u0301id" };
    for (const words of [composed, decomposed]) {
      expect(
        parseCoordinates(
          "26.2041 su\u0301id, 28.0473 oo\u0301s",
          HEMISPHERES,
          words,
        ),
      ).toEqual(JOHANNESBURG);
      expect(
        parseCoordinates(
          "26.2041 s\u00fAid, 28.0473 o\u00f3s",
          HEMISPHERES,
          words,
        ),
      ).toEqual(JOHANNESBURG);
    }
  });

  it("does not read a stray combining mark as part of a number or sign", () => {
    expect(
      parseCoordinates("26.2041\u0301 S, 28.0473 E", HEMISPHERES, WORDS),
    ).toBeNull();
  });

  it("stays in proportion to a long text of the language's words", () => {
    const text = `26.2041 ${"suid ".repeat(24)}`;
    expect(parseCoordinates(text, HEMISPHERES, WORDS)).toBeNull();
  });
});

describe("a hemisphere letter written against the value after it", () => {
  it.each([
    ["26.2 E28.3", { lat: 26.2, lng: 28.3 }],
    ["26.2° E28.3°", { lat: 26.2, lng: 28.3 }],
    ["28.3 S26.2", { lat: -26.2, lng: 28.3 }],
  ])("belongs to that value in %s", (text, position) => {
    expect(parseCoordinates(text)).toEqual(position);
  });

  it.each(["26.2 S28.3 E", "26.2° S28.3° E", "26°12' S28°18' E"])(
    "belongs to the value before it when the last value has its own, as in %s",
    (text) => {
      expect(parseCoordinates(text)).toEqual({ lat: -26.2, lng: 28.3 });
    },
  );

  it("belongs to the value before it when it touches both", () => {
    expect(parseCoordinates("26.2S28.3")).toEqual({ lat: -26.2, lng: 28.3 });
  });
});
