// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type LanguageOption,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  type SettingsContentOptions,
  settingsContent,
} from "./settingsContent";

const english = new FakeMessageCatalogue();
const TWO: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

const DEFAULTS: SettingsContentOptions = {
  offered: [],
  automatic: "en-GB",
  persistent: true,
  privacyHref: "/privacy",
  privacyNote: undefined,
};

const content = (options: Partial<SettingsContentOptions> = {}) =>
  settingsContent(english, { ...DEFAULTS, ...options });

describe("settingsContent words", () => {
  it("names the section and each field", () => {
    const result = content();

    expect(result.title).toBe("Settings");
    expect(result.theme.label).toBe("Theme");
    expect(result.units.label).toBe("Units");
    expect(result.zoomButtons).toEqual({
      label: "Show zoom buttons",
      description: "Default: on for mouse, off for touch.",
    });
  });

  it("has no Map shape field: it belongs to Map style in the Layers panel", () => {
    expect(content()).not.toHaveProperty("mapShape");
  });

  it("offers System, Light and Dark, Metric and Imperial, by value", () => {
    const result = content();

    expect(result.theme.options).toEqual([
      { value: "system", label: "System" },
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark" },
    ]);
    expect(result.units.options).toEqual([
      { value: "metric", label: "Metric" },
      { value: "imperial", label: "Imperial" },
    ]);
  });

  it("looks every word up by its key, with no parameters, and writes none inline", () => {
    const catalogue = new FakeMessageCatalogue();

    settingsContent(catalogue, {
      ...DEFAULTS,
      offered: TWO,
      persistent: false,
    });

    expect(new Set(catalogue.calls.map((call) => call.key))).toEqual(
      new Set([
        "settings.title",
        "settings.theme.label",
        "settings.theme.system",
        "settings.theme.light",
        "settings.theme.dark",
        "settings.units.label",
        "settings.units.metric",
        "settings.units.imperial",
        "settings.language.label",
        "settings.language.autoNamed",
        "settings.language.tryAgain",
        "settings.zoomButtons.label",
        "settings.zoomButtons.description",
        "settings.notSaved",
        "settings.privacy.heading",
        "settings.privacy.link",
        "settings.privacy.default",
      ]),
    );
    for (const call of catalogue.calls) {
      expect(call.params).toEqual(
        call.key === "settings.language.autoNamed"
          ? { language: "English" }
          : {},
      );
    }
  });

  it("speaks the catalogue's language", () => {
    const afrikaans = new FakeMessageCatalogue({
      overrides: {
        "settings.title": "Instellings",
        "settings.theme.dark": "Donker",
        "settings.zoomButtons.description": "Aan met 'n muis.",
      },
    });

    const result = settingsContent(afrikaans, DEFAULTS);

    expect(result.title).toBe("Instellings");
    expect(result.theme.options.at(-1)?.label).toBe("Donker");
    expect(result.zoomButtons.description).toBe("Aan met 'n muis.");
  });
});

describe("settingsContent language", () => {
  it("has no language control when the host offers none or only one", () => {
    expect(content({ offered: [] }).language).toBeUndefined();
    expect(content({ offered: [TWO[0] as LanguageOption] }).language).toBe(
      undefined,
    );
  });

  it("has Automatic and each offered language, with the label and Try again", () => {
    const result = content({ offered: TWO }).language;

    expect(result?.label).toBe("Language");
    expect(result?.tryAgain).toBe("Try again");
    expect(result?.options).toEqual([
      { value: "auto", label: "English (automatic)" },
      { value: "en-GB", label: "English", lang: "en-GB", dir: "ltr" },
      { value: "af", label: "Afrikaans", lang: "af", dir: "ltr" },
    ]);
  });

  it("names the language Automatic resolves to", () => {
    const result = content({ offered: TWO, automatic: "af" }).language;

    expect(result?.options[0]?.label).toBe("Afrikaans (automatic)");
  });
});

describe("settingsContent not-saved note", () => {
  it("is absent when settings are remembered", () => {
    expect(content({ persistent: true }).notSaved).toBeUndefined();
  });

  it("is the catalogue's words when storage is blocked", () => {
    expect(content({ persistent: false }).notSaved).toBe(
      "Changes are not kept on this device.",
    );
  });

  it("is not looked up while settings are remembered", () => {
    const catalogue = new FakeMessageCatalogue();

    settingsContent(catalogue, { ...DEFAULTS, persistent: true });

    expect(catalogue.calls.map((call) => call.key)).not.toContain(
      "settings.notSaved",
    );
  });
});

describe("settingsContent privacy", () => {
  const DEFAULT_NOTE = EN_GB_CATALOGUE["settings.privacy.default"];

  it("says the catalogue's default, with a link to the policy, when the host gives nothing", () => {
    expect(content().privacy).toEqual({
      heading: "Privacy",
      statement: DEFAULT_NOTE,
      link: { href: "/privacy", label: "Privacy policy" },
    });
  });

  it("names no provider in the default, which points to the policy instead", () => {
    expect(DEFAULT_NOTE).not.toMatch(/Nominatim|OpenStreetMap|MapCairn/);
  });

  it("says the host's own note in place of the default", () => {
    const result = content({ privacyNote: "Host note." }).privacy;

    expect(result?.statement).toBe("Host note.");
  });

  it("says nothing for an empty or null note, which is not the default, and keeps the link", () => {
    for (const privacyNote of ["", null]) {
      const result = content({ privacyNote }).privacy;

      expect(result?.statement).toBeNull();
      expect(result?.link?.href).toBe("/privacy");
    }
  });

  it("does not look the default up when the host gave a note, even an empty one", () => {
    const catalogue = new FakeMessageCatalogue();

    settingsContent(catalogue, { ...DEFAULTS, privacyNote: "" });

    expect(catalogue.calls.map((call) => call.key)).not.toContain(
      "settings.privacy.default",
    );
  });

  it("links to the address it is given, a path on the site or a web address", () => {
    expect(content({ privacyHref: "/en/privacy" }).privacy?.link?.href).toBe(
      "/en/privacy",
    );
    expect(
      content({ privacyHref: "https://example.org/privacy" }).privacy?.link
        ?.href,
    ).toBe("https://example.org/privacy");
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "//evil.example",
    "/\\evil.example",
    "",
  ])("draws no link for %j, and keeps the statement", (privacyHref) => {
    const result = content({ privacyHref, privacyNote: "Host note." }).privacy;

    expect(result?.link).toBeUndefined();
    expect(result?.statement).toBe("Host note.");
  });

  it("has no Privacy subsection with neither a link nor a statement", () => {
    expect(
      content({ privacyHref: "", privacyNote: null }).privacy,
    ).toBeUndefined();
    expect(
      content({ privacyHref: "javascript:1", privacyNote: "" }).privacy,
    ).toBeUndefined();
  });

  it("looks up the privacy heading and link only when the subsection is drawn", () => {
    const catalogue = new FakeMessageCatalogue();

    settingsContent(catalogue, {
      ...DEFAULTS,
      privacyHref: "",
      privacyNote: null,
    });

    const keys = catalogue.calls.map((call) => call.key);
    expect(keys).not.toContain("settings.privacy.heading");
    expect(keys).not.toContain("settings.privacy.link");
  });
});
