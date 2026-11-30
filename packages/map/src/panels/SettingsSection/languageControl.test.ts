// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type LanguageOption } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  AUTOMATIC,
  announceLanguageFailure,
  failedLanguageLabel,
  languageChoice,
  languageItems,
  selectedLanguage,
} from "./languageControl";

const OFFERED: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

describe("languageItems", () => {
  it("lists Automatic first, then each offered language in its own language", () => {
    const english = new FakeMessageCatalogue();

    expect(languageItems(english.t, OFFERED)).toEqual([
      { value: AUTOMATIC, label: "Automatic" },
      { value: "en-GB", label: "English", lang: "en-GB" },
      { value: "af", label: "Afrikaans", lang: "af" },
    ]);
  });

  it("asks the catalogue for the Automatic label by its key", () => {
    const english = new FakeMessageCatalogue();

    languageItems(english.t, OFFERED);

    expect(english.calls).toContainEqual({
      key: "settings.language.auto",
      params: {},
    });
  });

  it("uses a value that no language tag can equal for Automatic", () => {
    expect(OFFERED.map(({ tag }) => tag)).not.toContain(AUTOMATIC);
    expect(AUTOMATIC).toBe("auto");
  });
});

describe("failedLanguageLabel", () => {
  it("names the language that failed, as the host labels it", () => {
    expect(failedLanguageLabel(OFFERED, "af")).toBe("Afrikaans");
  });

  it("is undefined when nothing failed", () => {
    expect(failedLanguageLabel(OFFERED, null)).toBeUndefined();
  });

  it("is undefined for a failure of a language the host does not offer", () => {
    expect(failedLanguageLabel(OFFERED, "fr")).toBeUndefined();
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
