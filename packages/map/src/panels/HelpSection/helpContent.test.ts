// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DRAW_KEY_HELP,
  FakeMessageCatalogue,
  MAP_KEY_HELP,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { type HelpContentOptions, helpContent } from "./helpContent";

const english = new FakeMessageCatalogue();
const words = (text: string) => resolveText(english, text);

const ALL: HelpContentOptions = {
  finePointer: true,
  hasTour: true,
  hasSearch: true,
  shortcuts: {},
};

const ids = (options: Partial<HelpContentOptions> = {}) =>
  helpContent(english, { ...ALL, ...options }).subsections.map(
    (subsection) => subsection.testId ?? subsection.heading,
  );

describe("helpContent", () => {
  it("titles the section and says what a link that opens a tab says", () => {
    const content = helpContent(english, ALL);

    expect(content.title).toBe("Help");
    expect(content.newTabNote).toBe(english.t("layers.card.opensInNewTab", {}));
  });

  it("lists the tour, search, keyboard, drawing and accessibility topics in that order", () => {
    expect(ids()).toEqual([
      "Tour",
      "help-search",
      "help-keyboard",
      "help-drawing",
      "Accessibility",
    ]);
  });

  it("offers the tour only when the host can start one", () => {
    expect(ids({ hasTour: false })).not.toContain("Tour");
    const tour = helpContent(english, ALL).subsections[0];
    expect(tour?.action).toBe(english.t("panels.help.tourStart", {}));
    expect(tour?.text).toBe(english.t("panels.help.tourDescription", {}));
  });

  it("leaves Search out when the map has no search box", () => {
    expect(ids({ hasSearch: false })).not.toContain("help-search");
  });

  it("leaves both shortcut groups out without a fine pointer", () => {
    expect(ids({ finePointer: false })).toEqual([
      "Tour",
      "help-search",
      "Accessibility",
    ]);
  });

  it("leaves the Drawing group out when the map has no drawing", () => {
    const found = ids({ shortcuts: { drawing: false } });
    expect(found).not.toContain("help-drawing");
    expect(found).toContain("help-keyboard");
  });

  it("lists every map shortcut with its words, and the drawing ones apart", () => {
    const [keyboard, drawing] = helpContent(english, ALL).subsections.filter(
      (subsection) => subsection.shortcuts !== undefined,
    );

    expect(keyboard?.shortcuts).toEqual(
      MAP_KEY_HELP.map((entry) => ({
        keys: words(entry.keys),
        description: words(entry.description),
      })),
    );
    expect(drawing?.shortcuts).toEqual(
      DRAW_KEY_HELP.map((entry) => ({
        keys: words(entry.keys),
        description: words(entry.description),
      })),
    );
  });

  it("leaves out the P and I lines for a map without a pin or identify", () => {
    const keysOf = (shortcuts: HelpContentOptions["shortcuts"]) =>
      helpContent(english, { ...ALL, shortcuts })
        .subsections.find((subsection) => subsection.testId === "help-keyboard")
        ?.shortcuts?.map((line) => line.keys);

    expect(keysOf({ pin: false })).not.toContain("P");
    expect(keysOf({ pin: false })).toContain("I");
    expect(keysOf({ identify: false })).not.toContain("I");
    expect(keysOf({ identify: false })).toContain("P");
  });

  it("asks the catalogue for each heading and text by key, with no parameters", () => {
    const catalogue = new FakeMessageCatalogue();
    helpContent(catalogue, ALL);

    expect(catalogue.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "panels.help.title",
        "panels.help.tourHeading",
        "panels.help.tourDescription",
        "panels.help.tourStart",
        "panels.help.searchHeading",
        "panels.help.searchDescription",
        "panels.help.keyboardHeading",
        "panels.help.drawingHeading",
        "panels.help.accessibilityHeading",
        "panels.help.accessibilityDescription",
      ]),
    );
    for (const call of catalogue.calls) {
      expect(call.params).toEqual({});
    }
  });

  it("speaks in the language the catalogue has", () => {
    const catalogue = new FakeMessageCatalogue({
      overrides: {
        "keyHelp.keys.arrowKeys": "Pyltoetse",
        "keyHelp.map.pan": "Skuif die kaart",
      },
    });

    const keyboard = helpContent(catalogue, ALL).subsections.find(
      (subsection) => subsection.testId === "help-keyboard",
    );

    expect(keyboard?.shortcuts?.[0]).toEqual({
      keys: "Pyltoetse",
      description: "Skuif die kaart",
    });
  });
});
