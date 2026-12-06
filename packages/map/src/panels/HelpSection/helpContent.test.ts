// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DRAW_KEY_HELP,
  FakeMessageCatalogue,
  MAP_KEY_HELP,
  type MessageKey,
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
    expect(tour?.tourAction).toBe(english.t("panels.help.tourStart", {}));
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

  it("ends the Keyboard group with the palette's line when the map has the shortcut, worded for its keys", () => {
    const keyboard = helpContent(english, {
      ...ALL,
      shortcuts: {
        palette: {
          keys: "keyHelp.keys.paletteMeta",
          description: "keyHelp.map.palette",
        },
      },
    }).subsections.find((subsection) => subsection.testId === "help-keyboard");

    expect(keyboard?.shortcuts?.at(-1)).toEqual({
      keys: "Command + K",
      description: "Open commands",
    });
    expect(keyboard?.shortcuts).toHaveLength(MAP_KEY_HELP.length + 1);
  });

  it("has no palette line without the shortcut", () => {
    const keyboard = helpContent(english, ALL).subsections.find(
      (subsection) => subsection.testId === "help-keyboard",
    );

    expect(keyboard?.shortcuts).toHaveLength(MAP_KEY_HELP.length);
  });

  const HELP_KEYS: readonly MessageKey[] = [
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
    "layers.card.opensInNewTab",
  ];
  const SHORTCUT_KEYS: readonly MessageKey[] = [
    ...MAP_KEY_HELP,
    ...DRAW_KEY_HELP,
  ].flatMap((entry) => [entry.keys, entry.description]);

  it("asks the catalogue for exactly these keys, each with no parameters", () => {
    const catalogue = new FakeMessageCatalogue();
    helpContent(catalogue, ALL);

    expect(
      [...new Set(catalogue.calls.map((call) => call.key))].sort(),
    ).toEqual([...new Set([...HELP_KEYS, ...SHORTCUT_KEYS])].sort());
    for (const call of catalogue.calls) {
      expect(call.params).toEqual({});
    }
  });

  it("writes no copy of its own: every string it returns is the catalogue's", () => {
    const marked = (key: string) => `[${key}]`;
    const overrides = Object.fromEntries(
      [...HELP_KEYS, ...SHORTCUT_KEYS].map((key) => [key, marked(key)]),
    ) as Partial<Record<MessageKey, string>>;
    const catalogue = new FakeMessageCatalogue({ overrides });

    const content = helpContent(catalogue, ALL);

    const strings = [
      content.title,
      content.newTabNote,
      ...content.subsections.flatMap((subsection) => [
        subsection.heading,
        subsection.text,
        subsection.tourAction,
        ...(subsection.shortcuts ?? []).flatMap((line) => [
          line.keys,
          line.description,
        ]),
      ]),
    ].filter((text): text is string => text !== undefined);
    expect(strings.length).toBeGreaterThan(20);
    for (const text of strings) {
      expect(text, text).toMatch(/^\[.+\]$/);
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
