// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createLanguageCatalogue, FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { automaticLanguageOf } from "./sheetPartServices";

const catalogue = createLanguageCatalogue(
  [
    { tag: "en-GB", label: "English" },
    { tag: "af", label: "Afrikaans" },
  ],
  "en-GB",
  () => new FakeMessageCatalogue(),
);

describe("automaticLanguageOf", () => {
  it("is the first browser language the host offers", () => {
    expect(automaticLanguageOf(catalogue, ["fr", "af-ZA", "en"])).toBe("af");
  });

  it("is the host's default when the browser asks for nothing it offers", () => {
    expect(automaticLanguageOf(catalogue, ["fr"])).toBe("en-GB");
    expect(automaticLanguageOf(catalogue, [])).toBe("en-GB");
  });

  it("is empty for a host with no languages", () => {
    expect(automaticLanguageOf(undefined, ["af"])).toBe("");
  });
});
