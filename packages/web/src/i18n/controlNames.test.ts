// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { HOST_MESSAGES } from "./hostMessages";

/**
 * Copy that tells a person where to look ("Choose Draw on the map", "press
 * Get route") names a control by its label. When a control is renamed or
 * removed, that copy keeps the old name until a review notices. This test
 * reads every English string for a capitalised name after an instruction
 * verb and fails when no catalogue string is that name.
 */

const INSTRUCTION =
  /\b(?:use|press|choose|select|open|click|tap)\s+([A-Z][^.,;]*)/gi;

/** Capitalised words after an instruction verb that are not controls: keys and file formats. */
const NOT_CONTROLS: readonly string[] = [
  "Enter",
  "Escape",
  "Tab",
  "GeoJSON",
  "GPX",
  "KML",
  "KMZ",
  "WKT",
  "CSV",
];

/** True when `text` starts with `name` as whole words. */
function startsWithName(text: string, name: string): boolean {
  return text === name || text.startsWith(`${name} `);
}

/** Every catalogue string that is short enough to be a control's label (no sentence). */
function labelsIn(texts: readonly string[]): string[] {
  return texts.filter((text) => !text.includes(".") && !text.includes("{"));
}

/**
 * The names a string quotes as a control that no label matches. A capital
 * after the verb is only read when it starts a word, so "Open source" in
 * running text is not a control name.
 */
function missingControlNames(
  text: string,
  labels: readonly string[],
): string[] {
  const missing: string[] = [];
  for (const match of text.matchAll(INSTRUCTION)) {
    const named = match[1] ?? "";
    const first = named.split(" ")[0] ?? "";
    const isCapital =
      first[0] === first[0]?.toUpperCase() && /^[A-Z]/.test(first);
    const isLabel = labels.some((label) => startsWithName(named, label));
    if (isCapital && !NOT_CONTROLS.includes(first) && !isLabel) {
      missing.push(named);
    }
  }
  return missing;
}

describe("control names in catalogue copy", () => {
  it("fails on a string that names a button no label matches", () => {
    const labels = ["Layers", "Draw"];
    expect(missingControlNames("Choose Map options to begin.", labels)).toEqual(
      ["Map options to begin"],
    );
  });

  it("accepts a current control, a key and a file format", () => {
    const labels = ["Layers", "Draw"];
    expect(missingControlNames("Choose Draw on the map.", labels)).toEqual([]);
    expect(missingControlNames("then press Enter.", labels)).toEqual([]);
    expect(missingControlNames("Use GeoJSON or GPX.", labels)).toEqual([]);
    expect(missingControlNames("Open source software.", labels)).toEqual([]);
  });

  it("finds no stale control name in the SDK or the reference site's English", () => {
    const texts = [
      ...Object.values(EN_GB_CATALOGUE),
      ...Object.values(HOST_MESSAGES),
    ];
    const labels = labelsIn(texts);
    const stale = texts.flatMap((text) => missingControlNames(text, labels));
    expect(stale).toEqual([]);
  });
});
