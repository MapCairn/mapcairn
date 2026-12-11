// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE, type LanguagePack } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { AF_CATALOGUE } from "../testing/afCatalogue";
import {
  DEFAULT_LANGUAGE,
  HOST_LANGUAGE_CATALOGUE,
  loadLanguage,
  OFFERED_LANGUAGE_TAGS,
  OFFERED_LANGUAGES,
} from "./hostLanguages";

describe("the host's languages", () => {
  it("offers English, the default, then Afrikaans, each named in its own language", () => {
    expect(OFFERED_LANGUAGES).toEqual([
      { tag: "en-GB", label: "English", direction: "ltr" },
      { tag: "af", label: "Afrikaans", direction: "ltr" },
    ]);
    expect(OFFERED_LANGUAGE_TAGS).toEqual(["en-GB", "af"]);
    expect(HOST_LANGUAGE_CATALOGUE.defaultLanguage).toBe(DEFAULT_LANGUAGE);
  });

  it("loads the default language straight away, from the English catalogue", () => {
    const messages = HOST_LANGUAGE_CATALOGUE.load("en-GB");
    expect(messages).not.toBeInstanceOf(Promise);
    const loaded = messages as Awaited<typeof messages>;
    expect(loaded.language).toBe("en-GB");
    expect(loaded.t("app.sheetTitle.settings", {})).toBe(
      EN_GB_CATALOGUE["app.sheetTitle.settings"],
    );
  });

  it("loads Afrikaans on demand, with no key falling back to English", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const pending = loadLanguage("af");
    expect(pending).toBeInstanceOf(Promise);
    const messages = await pending;
    expect(messages.language).toBe("af");
    expect(messages.t("app.sheetTitle.settings", {})).toBe("Instellings");
    expect(messages.plural("announce.searchResults", { count: 2 })).toBe(
      "2 resultate",
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("offers Afrikaans through the catalogue the services get", async () => {
    const messages = await HOST_LANGUAGE_CATALOGUE.load("af");
    expect(messages.t("tools.search.places", {})).toBe(
      AF_CATALOGUE["tools.search.places"],
    );
  });

  it("offers each pack the SDK ships under the tag and label of the pack, and only those", async () => {
    const packs = import.meta.glob<Record<string, LanguagePack>>(
      "../../../core/src/languages/*.ts",
      { eager: true },
    );
    const shipped = Object.values(packs).map((module) => {
      const [pack] = Object.values(module);
      return { tag: pack?.tag, label: pack?.label };
    });
    const offered = OFFERED_LANGUAGES.filter(
      ({ tag }) => tag !== DEFAULT_LANGUAGE,
    ).map(({ tag, label }) => ({ tag, label }));
    expect(offered).toEqual(shipped);
    for (const { tag } of offered) {
      expect((await loadLanguage(tag)).language).toBe(tag);
    }
  });

  it("refuses a language it has no messages for", () => {
    expect(() => loadLanguage("fr")).toThrow('no messages for "fr"');
  });
});
