// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type LanguageOption } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  AUTOMATIC,
  announceLanguageChange,
  announceLanguageFailure,
  languageChoice,
  languageItems,
  languageLabel,
  selectedLanguage,
} from "./languageControl";

const OFFERED: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

describe("languageItems", () => {
  const items = (automatic: string, offered = OFFERED) =>
    languageItems(new FakeMessageCatalogue().t, offered, automatic);

  it("lists Automatic first, naming the language it resolves to, then each offered language in the host's order", () => {
    expect(items("af")).toEqual([
      { value: AUTOMATIC, label: "Afrikaans (automatic)" },
      { value: "en-GB", label: "English", lang: "en-GB", dir: "ltr" },
      { value: "af", label: "Afrikaans", lang: "af", dir: "ltr" },
    ]);
  });

  it("shows no raw tag when the language Automatic resolves to is not offered", () => {
    const labels = items("zz-ZZ").map(({ label }) => label);

    expect(labels[0]).toBe("Language (automatic)");
    expect(labels.join(" ")).not.toContain("zz");
  });

  it("never sorts the languages", () => {
    const reversed = [...OFFERED].reverse();

    expect(items("en-GB", reversed).map(({ value }) => value)).toEqual([
      AUTOMATIC,
      "af",
      "en-GB",
    ]);
  });

  it("marks a right-to-left language with its direction, from the host's option or the tag", () => {
    const offered: readonly LanguageOption[] = [
      { tag: "en-GB", label: "English" },
      { tag: "ar", label: "العربية" },
      { tag: "xx", label: "Xx", direction: "rtl" },
    ];

    expect(items("en-GB", offered).map(({ dir }) => dir)).toEqual([
      undefined,
      "ltr",
      "rtl",
      "rtl",
    ]);
  });

  it("asks the catalogue for the Automatic label by its key, with the language's name", () => {
    const english = new FakeMessageCatalogue();

    languageItems(english.t, OFFERED, "af");

    expect(english.calls).toContainEqual({
      key: "settings.language.autoNamed",
      params: { language: "Afrikaans" },
    });
  });

  it("uses a value that no language tag can equal for Automatic", () => {
    expect(OFFERED.map(({ tag }) => tag)).not.toContain(AUTOMATIC);
    expect(AUTOMATIC).toBe("auto");
  });
});

describe("languageLabel", () => {
  it("names the language, as the host labels it", () => {
    expect(languageLabel(OFFERED, "af")).toBe("Afrikaans");
  });

  it("is undefined for no language", () => {
    expect(languageLabel(OFFERED, null)).toBeUndefined();
  });

  it("is undefined for a language the host does not offer", () => {
    expect(languageLabel(OFFERED, "fr")).toBeUndefined();
  });
});

describe("selectedLanguage", () => {
  const select = (
    stored: string | null,
    shown: string,
    failed: string | null = null,
  ) => selectedLanguage({ offered: OFFERED, stored, shown, failed });

  it("is Automatic when nothing is stored", () => {
    expect(select(null, "en-GB")).toBe(AUTOMATIC);
  });

  it("is the stored language when the host offers it", () => {
    expect(select("af", "en-GB")).toBe("af");
  });

  it("is Automatic for a stored language the host does not offer", () => {
    expect(select("fr", "en-GB")).toBe(AUTOMATIC);
  });

  it("is the language on screen while the stored one has failed to load", () => {
    expect(select("af", "en-GB", "af")).toBe("en-GB");
  });

  it("is Automatic when the language on screen is not one the host offers", () => {
    expect(select("af", "fr", "af")).toBe(AUTOMATIC);
  });

  it("keeps the stored language when a different one failed", () => {
    expect(select("en-GB", "en-GB", "af")).toBe("en-GB");
  });

  it("keeps Automatic while the language Automatic resolved to has failed", () => {
    expect(select(null, "en-GB", "af")).toBe(AUTOMATIC);
  });
});

describe("languageChoice", () => {
  it("retries when the person picks the language that failed and it is the stored one", () => {
    expect(languageChoice("af", { failed: "af", stored: "af" })).toEqual({
      action: "retry",
    });
  });

  it("stores the language that failed through Automatic, which is then retried by the load", () => {
    expect(languageChoice("af", { failed: "af", stored: null })).toEqual({
      action: "store",
      language: "af",
    });
  });

  it("stores another language", () => {
    expect(languageChoice("en-GB", { failed: "af", stored: "af" })).toEqual({
      action: "store",
      language: "en-GB",
    });
  });

  it("stores null for Automatic", () => {
    expect(languageChoice(AUTOMATIC, { failed: "af", stored: "af" })).toEqual({
      action: "store",
      language: null,
    });
  });

  it("does not retry through Automatic when Automatic resolved to the language that failed: Try again is the only route", () => {
    expect(languageChoice(AUTOMATIC, { failed: "af", stored: null })).toEqual({
      action: "store",
      language: null,
    });
  });

  it("stores the choice when nothing has failed", () => {
    expect(languageChoice("af", { failed: null, stored: "af" })).toEqual({
      action: "store",
      language: "af",
    });
  });
});

describe("announceLanguageFailure", () => {
  it("announces the failure once as a message, kept, politely", () => {
    const announce = vi.fn<Announce>();

    announceLanguageFailure(announce, "Afrikaans");

    expect(announce).toHaveBeenCalledExactlyOnceWith(
      {
        key: "settings.language.loadFailed",
        params: { language: "Afrikaans" },
      },
      { keep: true },
    );
  });

  it("announces nothing when no language has failed", () => {
    const announce = vi.fn();

    announceLanguageFailure(announce, undefined);

    expect(announce).not.toHaveBeenCalled();
  });
});

describe("announceLanguageChange", () => {
  it("says the language now shown, as a message and politely, without keeping it", () => {
    const announce = vi.fn<Announce>();

    announceLanguageChange(announce, "Français");

    expect(announce).toHaveBeenCalledExactlyOnceWith({
      key: "settings.language.changed",
      params: { language: "Français" },
    });
  });
});
