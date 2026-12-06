// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("treats a source of none as another platform", () => {
    expect(paletteKeyPlatform(undefined)).toBe("other");
  });

  describe("with no navigator at all, as on a server", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");

    afterEach(() => {
      if (original !== undefined) {
        Object.defineProperty(globalThis, "navigator", original);
      }
    });

    it("reads the default source and finds none, so the answer is another platform", () => {
      expect(Reflect.deleteProperty(globalThis, "navigator")).toBe(true);
      expect(typeof navigator).toBe("undefined");

      expect(paletteKeyPlatform()).toBe("other");
    });
  });

  it("reads the page's own navigator when it is given none", () => {
    const platform = vi.spyOn(navigator, "platform", "get");

    platform.mockReturnValue("MacIntel");
    expect(paletteKeyPlatform()).toBe("apple");
    platform.mockReturnValue("Win32");
    expect(paletteKeyPlatform()).toBe("other");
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
