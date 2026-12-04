// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createLanguageCatalogue, FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  type DocumentLanguageInputs,
  documentLanguageFor,
} from "./documentLanguage";

const LOAD = (tag: string) => new FakeMessageCatalogue({ language: tag });

const OFFERED = createLanguageCatalogue(
  [
    { tag: "en-GB", label: "English" },
    { tag: "af", label: "Afrikaans" },
    { tag: "ar", label: "Arabic" },
    { tag: "he", label: "Hebrew", direction: "ltr" },
  ],
  "en-GB",
  LOAD,
);

const BASE: DocumentLanguageInputs = {
  language: "en-GB",
  languages: OFFERED,
  choice: null,
  browserLanguages: ["en-GB"],
  failed: null,
  current: "en-GB",
};

describe("documentLanguageFor", () => {
  it("is the language in use, left to right for English", () => {
    expect(documentLanguageFor(BASE)).toEqual({ lang: "en-GB", dir: "ltr" });
  });

  it("follows the language, right to left where it reads so", () => {
    expect(
      documentLanguageFor({ ...BASE, language: "ar", choice: "ar" }),
    ).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("takes the direction the host gives a language over the one the language implies", () => {
    expect(
      documentLanguageFor({ ...BASE, language: "he", choice: "he" }),
    ).toEqual({ lang: "he", dir: "ltr" });
  });

  it("uses the language alone when the host offers none to choose between", () => {
    expect(
      documentLanguageFor({ ...BASE, languages: undefined, language: "ar" }),
    ).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("leaves the pre-paint language while the chosen one is still loading", () => {
    expect(
      documentLanguageFor({ ...BASE, choice: "ar", current: "ar" }),
    ).toBeUndefined();
  });

  it("resolves the wanted language from the browser's when no choice is stored", () => {
    expect(
      documentLanguageFor({
        ...BASE,
        browserLanguages: ["af-ZA"],
        current: "af",
      }),
    ).toBeUndefined();
  });

  it("returns to the language in use when the one the document has is not the wanted one", () => {
    expect(
      documentLanguageFor({ ...BASE, choice: "ar", current: "af" }),
    ).toEqual({ lang: "en-GB", dir: "ltr" });
  });

  it("returns to the language in use when the pre-paint language fails to load", () => {
    expect(
      documentLanguageFor({
        ...BASE,
        choice: "ar",
        current: "ar",
        failed: "ar",
      }),
    ).toEqual({ lang: "en-GB", dir: "ltr" });
  });
});
