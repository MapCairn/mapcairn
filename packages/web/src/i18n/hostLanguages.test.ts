// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  HOST_LANGUAGE_CATALOGUE,
  loadLanguage,
  OFFERED_LANGUAGE_TAGS,
  OFFERED_LANGUAGES,
} from "./hostLanguages";

describe("the host's languages", () => {
  it("offers English only, named in its own language, so no switcher shows", () => {
    expect(OFFERED_LANGUAGES).toEqual([
      { tag: "en-GB", label: "English", direction: "ltr" },
    ]);
    expect(OFFERED_LANGUAGE_TAGS).toEqual(["en-GB"]);
    expect(HOST_LANGUAGE_CATALOGUE.defaultLanguage).toBe(DEFAULT_LANGUAGE);
  });

  it("loads English straight away, from the English catalogue", () => {
    const loaded = HOST_LANGUAGE_CATALOGUE.load("en-GB");
    expect(loaded).not.toBeInstanceOf(Promise);
    const messages = loaded as Awaited<typeof loaded>;
    expect(messages.language).toBe("en-GB");
    expect(messages.t("app.sheetTitle.settings", {})).toBe(
      EN_GB_CATALOGUE["app.sheetTitle.settings"],
    );
  });

  it("refuses a language it has no messages for", () => {
    expect(() => loadLanguage("af")).toThrow('no messages for "af"');
    expect(() => loadLanguage("fr")).toThrow('no messages for "fr"');
  });
});
