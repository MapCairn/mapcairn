// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalog } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createSheetWords, sheetWords } from "./sheetWords";

describe("createSheetWords", () => {
  it("gives the same object until the catalog changes", () => {
    const messages = new FakeMessageCatalog();
    const wordsOf = createSheetWords();

    const first = wordsOf(messages);

    expect(wordsOf(messages)).toBe(first);
    expect(wordsOf(new FakeMessageCatalog())).not.toBe(first);
  });

  it("is kept for one sheet, so two sheets share nothing", () => {
    const messages = new FakeMessageCatalog();

    expect(createSheetWords()(messages)).not.toBe(createSheetWords()(messages));
  });
});

describe("sheetWords", () => {
  it("looks up the handle's and the close button's names by key", () => {
    const messages = new FakeMessageCatalog();
    const words = sheetWords(messages);
    expect(words).toEqual({ resize: "Resize panel", close: "Close" });
    expect(messages.calls).toEqual([
      { key: "chrome.sheet.resize", params: {} },
      { key: "chrome.sheet.close", params: {} },
    ]);
  });
});
