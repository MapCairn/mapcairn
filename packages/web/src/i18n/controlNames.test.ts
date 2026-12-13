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
 * verb and fails when it is not the label of a control: a key under
 * `chrome.` (the bar and the end stack), a sheet title, a `tools.` label or
 * `app.tryAgain`. A name that only starts with a current label, such as
 * "Draw shapes" after "Draw", is stale too.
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

/** The words that may follow a control's name in a sentence ("Draw on the map"). */
const JOINING_WORDS: readonly string[] = ["on", "or", "and", "in", "at", "to"];

/** Catalogue keys that hold the label of a control. */
const CONTROL_KEY = /^(?:chrome\.|app\.sheetTitle\.|tools\.|app\.tryAgain$)/;

/** The labels of the controls: values of the control keys that are a name, not a sentence. */
function controlLabels(): string[] {
  return Object.entries(EN_GB_CATALOGUE)
    .filter(([key]) => CONTROL_KEY.test(key))
    .map(([, text]) => text)
    .filter((text) => !text.includes(".") && !text.includes("{"));
}

/** True when `named` is `label`, alone or followed by a joining word or the end. */
function isLabelThenJoin(named: string, label: string): boolean {
  if (!named.startsWith(label)) {
    return false;
  }
  const rest = named.slice(label.length);
  if (rest === "") {
    return true;
  }
  const next = rest.startsWith(" ") ? (rest.slice(1).split(" ")[0] ?? "") : "";
  return JOINING_WORDS.includes(next);
}

/** The control names `text` instructs a person to use that no label matches. */
function missingControlNames(
  text: string,
  labels: readonly string[],
): string[] {
  const missing: string[] = [];
  for (const match of text.matchAll(INSTRUCTION)) {
    const named = match[1] ?? "";
    const first = named.split(" ")[0] ?? "";
    const isLabel = labels.some((label) => isLabelThenJoin(named, label));
    if (/^[A-Z]/.test(first) && !NOT_CONTROLS.includes(first) && !isLabel) {
      missing.push(named);
    }
  }
  return missing;
}

describe("control names in catalogue copy", () => {
  const labels = ["Layers", "Draw", "Get route"];

  it("fails on a name that no control has", () => {
    expect(missingControlNames("Open Map options to begin.", labels)).toEqual([
      "Map options to begin",
    ]);
  });

  it("fails on a renamed control that still starts with the current label", () => {
    expect(
      missingControlNames("Choose Draw shapes on the map.", labels),
    ).toEqual(["Draw shapes on the map"]);
  });

  it("accepts a current control, a key and a file format", () => {
    expect(missingControlNames("Choose Draw on the map.", labels)).toEqual([]);
    expect(missingControlNames("press Get route or choose", labels)).toEqual(
      [],
    );
    expect(missingControlNames("then press Enter.", labels)).toEqual([]);
    expect(missingControlNames("Use GeoJSON or GPX.", labels)).toEqual([]);
    expect(missingControlNames("Open source software.", labels)).toEqual([]);
  });

  it("finds no stale control name in the SDK or the reference site's English", () => {
    const texts = [
      ...Object.values(EN_GB_CATALOGUE),
      ...Object.values(HOST_MESSAGES),
    ];
    const known = controlLabels();
    const stale = texts.flatMap((text) => missingControlNames(text, known));
    expect(stale).toEqual([]);
  });
});
