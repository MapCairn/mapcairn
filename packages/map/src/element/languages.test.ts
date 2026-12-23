// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildLanguages } from "./languages";
import { MapCairnError } from "./MapCairnError";

const AFRIKAANS = {
  tag: "af",
  label: "Afrikaans",
  messages: { "chrome.bar.layers": "Kaartopsies" },
};

afterEach(() => {
  vi.restoreAllMocks();
});

function problem(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(MapCairnError);
    expect((error as MapCairnError).kind).toBe("invalid-option");
    return (error as MapCairnError).message;
  }
  throw new Error("It did not throw.");
}

describe("buildLanguages", () => {
  it("offers no choice when there are no languages", () => {
    expect(buildLanguages(undefined, undefined)).toEqual({
      catalog: undefined,
      initial: null,
    });
  });

  it("puts English first and the page's languages after it", () => {
    const { catalog } = buildLanguages([AFRIKAANS], undefined);
    expect(catalog?.languages.map(({ tag }) => tag)).toEqual(["en-US", "af"]);
    expect(catalog?.languages[0]?.label).toBe("English");
    expect(catalog?.defaultLanguage).toBe("en-US");
  });

  it("loads a language over English, so a key it lacks reads in English", async () => {
    const { catalog } = buildLanguages([AFRIKAANS], undefined);
    const messages = await catalog?.load("af");
    expect(messages?.language).toBe("af");
    expect(messages?.t("chrome.bar.layers", {})).toBe("Kaartopsies");
    expect(messages?.t("chrome.sheet.close", {})).toBe("Close");
  });

  it("loads English as it is", async () => {
    const { catalog } = buildLanguages([AFRIKAANS], undefined);
    expect((await catalog?.load("en-US"))?.t("chrome.sheet.close", {})).toBe(
      "Close",
    );
  });

  it("has no messages for a tag it does not offer", () => {
    const { catalog } = buildLanguages([AFRIKAANS], undefined);
    expect(() => catalog?.load("fr")).toThrow(
      'The language "fr" is not offered.',
    );
  });

  it("carries a direction", () => {
    const { catalog } = buildLanguages(
      [{ tag: "ar", label: "العربية", direction: "rtl", messages: {} }],
      undefined,
    );
    expect(catalog?.languages[1]?.direction).toBe("rtl");
  });

  it("starts on the language named, and follows the browser when none is", () => {
    expect(buildLanguages([AFRIKAANS], "af").initial).toBe("af");
    expect(buildLanguages([AFRIKAANS], "en-US").initial).toBe("en-US");
    expect(buildLanguages([AFRIKAANS], undefined).initial).toBeNull();
  });

  it("names the fix for a language that is not offered", () => {
    expect(problem(() => buildLanguages([AFRIKAANS], "fr"))).toBe(
      'language "fr" is not offered. Use one of: en-US, af, or add it to languages.',
    );
    expect(problem(() => buildLanguages(undefined, "af"))).toBe(
      'language "af" is not offered. Use one of: en-US, or add it to languages.',
    );
  });

  it("refuses what is not a list of languages", () => {
    expect(problem(() => buildLanguages("af", undefined))).toBe(
      'languages must be a list, such as [{ tag: "fr", label: "Français", messages: {} }].',
    );
    expect(problem(() => buildLanguages([null], undefined))).toBe(
      "languages[0] must be an object with a tag, a label and messages.",
    );
  });

  it("refuses a tag that is not a tag, a label that is not text and a direction that is neither", () => {
    expect(
      problem(() => buildLanguages([{ ...AFRIKAANS, tag: "" }], undefined)),
    ).toBe('languages[0].tag must be a language tag such as "af".');
    expect(
      problem(() =>
        buildLanguages([{ ...AFRIKAANS, tag: "not a tag" }], undefined),
      ),
    ).toBe('languages[0].tag must be a language tag such as "af".');
    expect(
      problem(() => buildLanguages([{ ...AFRIKAANS, label: "" }], undefined)),
    ).toBe("languages[0].label must be the language's name, in that language.");
    expect(
      problem(() =>
        buildLanguages([{ ...AFRIKAANS, direction: "up" as never }], undefined),
      ),
    ).toBe('languages[0].direction must be "ltr" or "rtl".');
  });

  it("refuses messages that are not an object, and a value that is not text", () => {
    expect(
      problem(() =>
        buildLanguages([{ ...AFRIKAANS, messages: null as never }], undefined),
      ),
    ).toBe("languages[0].messages must be an object of message keys and text.");
    expect(
      problem(() =>
        buildLanguages(
          [{ ...AFRIKAANS, messages: { "chrome.sheet.close": 3 } as never }],
          undefined,
        ),
      ),
    ).toBe('languages[0].messages: "chrome.sheet.close" must be text.');
  });

  it("ignores a key this version has no message for, with one warning that names it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { catalog } = buildLanguages(
      [{ ...AFRIKAANS, messages: { "a.later.key": "x" } as never }],
      undefined,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('"a.later.key"');
    const messages = await catalog?.load("af");
    expect(messages?.t("chrome.sheet.close", {})).toBe("Close");
  });

  it("warns about no key a partial language leaves out", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { catalog } = buildLanguages([AFRIKAANS], undefined);
    const messages = await catalog?.load("af");
    messages?.t("chrome.sheet.close", {});
    messages?.t("app.sheetTitle.settings", {});
    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a tag used twice, English included", () => {
    expect(
      problem(() => buildLanguages([AFRIKAANS, AFRIKAANS], undefined)),
    ).toBe(
      'languages: the tag "af" is used twice. Give each language its own tag.',
    );
    expect(
      problem(() =>
        buildLanguages([{ ...AFRIKAANS, tag: "en-US" }], undefined),
      ),
    ).toBe(
      'languages: the tag "en-US" is used twice. Give each language its own tag. English (en-US) is always offered, so leave it out.',
    );
  });
});
