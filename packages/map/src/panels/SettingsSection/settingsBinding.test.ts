// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type LanguageOption,
  type Settings,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import type { SettingsSectionElement } from "./SettingsSectionElement";
import { createSettingsBinding, type SettingsInputs } from "./settingsBinding";

const OFFERED: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

const SETTINGS = { language: null } as unknown as Settings;

function inputs(patch: Partial<SettingsInputs> = {}): SettingsInputs {
  return {
    theme: "system",
    setTheme: vi.fn(),
    settings: SETTINGS,
    update: vi.fn(),
    persistent: true,
    finePointer: true,
    offered: OFFERED,
    automatic: "en-GB",
    direction: "ltr",
    privacyHref: "/privacy",
    privacyNote: undefined,
    ...patch,
  };
}

/** A binding with a section stand-in, drawn under the catalogue it is given. */
function bound() {
  const binding = createSettingsBinding();
  const section = {} as SettingsSectionElement;
  const announce = vi.fn<Announce>();
  const draw = (
    language: string,
    patch: Partial<SettingsInputs> = {},
  ): void => {
    const messages = new FakeMessageCatalogue({ language });
    binding.draw(section, inputs(patch), {
      headingId: "settings-heading",
      messages,
      announce,
    });
  };
  return { section, announce, draw };
}

describe("the Settings binding's language announcements", () => {
  it("says nothing when the section is first drawn", () => {
    const { announce, draw } = bound();

    draw("en-GB");

    expect(announce).not.toHaveBeenCalled();
  });

  it("says nothing when it draws again in the same language", () => {
    const { announce, draw } = bound();

    draw("af");
    draw("af");

    expect(announce).not.toHaveBeenCalled();
  });

  it("says the new language once, politely and not kept, when the language changes", () => {
    const { announce, draw } = bound();
    draw("en-GB");

    draw("af");
    draw("af");

    expect(announce).toHaveBeenCalledExactlyOnceWith({
      key: "settings.language.changed",
      params: { language: "Afrikaans" },
    });
  });

  it("says only the language it ends in when it changes more than once", () => {
    const { announce, draw } = bound();
    draw("en-GB");

    draw("af");
    draw("en-GB");

    expect(announce.mock.calls.map(([said]) => said)).toEqual([
      { key: "settings.language.changed", params: { language: "Afrikaans" } },
      { key: "settings.language.changed", params: { language: "English" } },
    ]);
  });

  it("says nothing for a language the host does not offer", () => {
    const { announce, draw } = bound();
    draw("en-GB");

    draw("fr");

    expect(announce).not.toHaveBeenCalled();
  });

  it("still announces a failed load, kept, and not as a change", () => {
    const { announce, draw } = bound();
    draw("en-GB");

    draw("en-GB", {
      languageLoad: { failed: "af", retrying: false, retry: vi.fn() },
    });

    expect(announce).toHaveBeenCalledExactlyOnceWith(
      {
        key: "settings.language.loadFailed",
        params: { language: "Afrikaans" },
      },
      { keep: true },
    );
  });

  it("hands the section the language Automatic resolves to in its content", () => {
    const { section, draw } = bound();

    draw("en-GB", { automatic: "af" });

    expect(section.content.language?.options[0]?.label).toBe(
      "Automatic (Afrikaans)",
    );
  });
});
