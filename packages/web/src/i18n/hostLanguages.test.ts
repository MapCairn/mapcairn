// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_US_CATALOG } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  HOST_LANGUAGE_CATALOG,
  loadLanguage,
  OFFERED_LANGUAGE_TAGS,
  OFFERED_LANGUAGES,
} from "./hostLanguages";

describe("the host's languages", () => {
  it("offers English only, named in its own language, so no switcher shows", () => {
    expect(OFFERED_LANGUAGES).toEqual([
      { tag: "en-US", label: "English", direction: "ltr" },
    ]);
    expect(OFFERED_LANGUAGE_TAGS).toEqual(["en-US"]);
    expect(HOST_LANGUAGE_CATALOG.defaultLanguage).toBe(DEFAULT_LANGUAGE);
  });

  it("loads English straight away, from the English catalog", () => {
    const loaded = HOST_LANGUAGE_CATALOG.load("en-US");
    expect(loaded).not.toBeInstanceOf(Promise);
    const messages = loaded as Awaited<typeof loaded>;
    expect(messages.language).toBe("en-US");
    expect(messages.t("app.sheetTitle.settings", {})).toBe(
      EN_US_CATALOG["app.sheetTitle.settings"],
    );
  });

  it("refuses a language it has no messages for", () => {
    expect(() => loadLanguage("af")).toThrow('no messages for "af"');
    expect(() => loadLanguage("fr")).toThrow('no messages for "fr"');
  });
});
