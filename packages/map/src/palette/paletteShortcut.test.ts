// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  paletteKeyHelp,
  paletteKeyPlatform,
  paletteShortcutOf,
} from "./paletteShortcut";

describe("paletteKeyPlatform", () => {
  it.each([
    ["MacIntel", undefined, "apple"],
    ["iPhone", undefined, "apple"],
    ["iPad", undefined, "apple"],
    ["Win32", undefined, "other"],
    ["Linux x86_64", undefined, "other"],
    ["", undefined, "other"],
    ["Win32", "macOS", "apple"],
    ["MacIntel", "Windows", "other"],
  ] as const)(
    "reads %j with user-agent platform %j as %s",
    (platform, brand, expected) => {
      expect(
        paletteKeyPlatform({
          platform,
          userAgentData: brand === undefined ? undefined : { platform: brand },
        }),
      ).toBe(expected);
    },
  );

  it("treats a page with no navigator as another platform", () => {
    expect(paletteKeyPlatform(undefined)).toBe("other");
  });
});

describe("paletteShortcutOf", () => {
  it("names Command and K for an Apple platform", () => {
    expect(paletteShortcutOf("apple")).toEqual({
      platform: "apple",
      keyShortcuts: "Meta+K",
      keys: "keyHelp.keys.paletteMeta",
    });
  });

  it("words the help line with the platform's keys", () => {
    expect(paletteKeyHelp(paletteShortcutOf("apple"))).toEqual({
      keys: "keyHelp.keys.paletteMeta",
      description: "keyHelp.map.palette",
    });
  });

  it("names Ctrl and K elsewhere", () => {
    expect(paletteShortcutOf("other")).toEqual({
      platform: "other",
      keyShortcuts: "Control+K",
      keys: "keyHelp.keys.paletteCtrl",
    });
  });
});
