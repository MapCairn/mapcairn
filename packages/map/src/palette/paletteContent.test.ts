// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { paletteContent, paletteCountText } from "./paletteContent";
import { paletteShortcutOf } from "./paletteShortcut";

const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

describe("paletteContent", () => {
  it("words the dialog from the catalogue, reusing Close and No results", () => {
    expect(paletteContent(messages, true)).toEqual({
      title: "Commands",
      inputLabel: "Find a place or a command",
      close: "Close",
      noResults: "No results",
      runFailed: "That command could not run.",
      footer: undefined,
    });
  });

  it("words the footer with the shortcut's keys for the platform, and has none without a shortcut", () => {
    expect(
      paletteContent(messages, true, paletteShortcutOf("other")).footer,
    ).toBe("Shortcut: Ctrl + K");
    expect(
      paletteContent(messages, true, paletteShortcutOf("apple")).footer,
    ).toBe("Shortcut: Command + K");
  });

  it("names the field for commands alone when no search can follow", () => {
    expect(paletteContent(messages, false).inputLabel).toBe("Find a command");
  });
});

describe("paletteCountText", () => {
  it("counts the rows with the plural form", () => {
    expect(paletteCountText(messages, 1)).toBe("1 result");
    expect(paletteCountText(messages, 4)).toBe("4 results");
  });

  it("says there are no results for an empty list", () => {
    expect(paletteCountText(messages, 0)).toBe("No results");
  });
});
