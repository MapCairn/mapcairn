// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { paletteShortcutOf } from "../palette/paletteShortcut";
import { mountedShortcuts } from "./mountedShortcuts";
import type { MapTool } from "./tools";

const shortcut = paletteShortcutOf("apple");

function shortcutsOf(tools: readonly MapTool[], hasLayers = false) {
  return mountedShortcuts(new Set(tools), hasLayers, shortcut);
}

describe("mountedShortcuts", () => {
  it("lists the palette's line, worded for the platform, only when the map names the tool", () => {
    expect(shortcutsOf(["commands"]).palette).toEqual({
      keys: "keyHelp.keys.paletteMeta",
      description: "keyHelp.map.palette",
    });
    expect(shortcutsOf(["settings"]).palette).toBeUndefined();
  });

  it("keeps the pin, identify and drawing lines as the tools decide", () => {
    expect(shortcutsOf(["layers", "draw"], true)).toMatchObject({
      pin: true,
      identify: true,
      drawing: true,
    });
    expect(shortcutsOf([])).toMatchObject({
      pin: false,
      identify: false,
      drawing: false,
    });
  });
});
