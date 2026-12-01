// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { sheetWords } from "./sheetWords";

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
