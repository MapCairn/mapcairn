// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createLanguageCatalog, FakeMessageCatalog } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { automaticLanguageOf } from "./sheetPartServices";

const catalog = createLanguageCatalog(
  [
    { tag: "en-US", label: "English" },
    { tag: "af", label: "Afrikaans" },
  ],
  "en-US",
  () => new FakeMessageCatalog(),
);

describe("automaticLanguageOf", () => {
  it("is the first browser language the host offers", () => {
    expect(automaticLanguageOf(catalog, ["fr", "af-ZA", "en"])).toBe("af");
  });

  it("is the host's default when the browser asks for nothing it offers", () => {
    expect(automaticLanguageOf(catalog, ["fr"])).toBe("en-US");
    expect(automaticLanguageOf(catalog, [])).toBe("en-US");
  });

  it("is empty for a host with no languages", () => {
    expect(automaticLanguageOf(undefined, ["af"])).toBe("");
  });
});
