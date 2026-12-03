// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createSheetWords, sheetWords } from "./sheetWords";

describe("createSheetWords", () => {
  it("gives the same object until the catalogue changes", () => {
    const messages = new FakeMessageCatalogue();
    const wordsOf = createSheetWords();

    const first = wordsOf(messages);

    expect(wordsOf(messages)).toBe(first);
    expect(wordsOf(new FakeMessageCatalogue())).not.toBe(first);
  });

  it("is kept for one sheet, so two sheets share nothing", () => {
    const messages = new FakeMessageCatalogue();

    expect(createSheetWords()(messages)).not.toBe(createSheetWords()(messages));
  });
});

describe("sheetWords", () => {
  it("looks up the handle's and the close button's names by key", () => {
    const messages = new FakeMessageCatalogue();
    const words = sheetWords(messages);
    expect(words).toEqual({ resize: "Resize panel", close: "Close" });
    expect(messages.calls).toEqual([
      { key: "chrome.sheet.resize", params: {} },
      { key: "chrome.sheet.close", params: {} },
    ]);
  });
});
