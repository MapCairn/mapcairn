// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import { createLanguageCatalog } from "./languageCatalog";

const ENGLISH = { tag: "en-US", label: "English" };
const AFRIKAANS = { tag: "af", label: "Afrikaans" };
const load = (tag: string) => new FakeMessageCatalog({ language: tag });

describe("createLanguageCatalog", () => {
  it("holds the languages in order, the default and the loader", () => {
    const catalog = createLanguageCatalog([ENGLISH, AFRIKAANS], "en-US", load);
    expect(catalog.languages).toEqual([ENGLISH, AFRIKAANS]);
    expect(catalog.defaultLanguage).toBe("en-US");
    expect(catalog.load("af")).toMatchObject({ language: "af" });
  });

  it("rejects an empty list, a repeated tag and a default that is not offered", () => {
    expect(() => createLanguageCatalog([], "en-US", load)).toThrow(
      "at least one language",
    );
    expect(() =>
      createLanguageCatalog([ENGLISH, ENGLISH], "en-US", load),
    ).toThrow('"en-US" is used twice');
    expect(() => createLanguageCatalog([ENGLISH], "af", load)).toThrow(
      'default language "af" is not in the catalog',
    );
  });
});
