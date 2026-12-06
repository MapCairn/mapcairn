// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MessageKey,
  PaletteKeyPlatform,
  ShippedKeyHelpEntry,
} from "@mapcairn/core";

/** What a browser says about the platform it runs on: the two fields this reads. */
export interface PlatformSource {
  readonly platform?: string;
  readonly userAgentData?: { readonly platform?: string };
}

/** How the palette's shortcut is named: for the machine, for the person, and as a platform. */
export interface PaletteShortcut {
  /** The platform whose modifier opens the palette. */
  readonly platform: PaletteKeyPlatform;
  /** The value of `aria-keyshortcuts`, which names the modifier as the ARIA specification does. */
  readonly keyShortcuts: string;
  /** The catalogue key for the keys as a person reads them. */
  readonly keys: MessageKey;
}

/** The platforms whose people press Command: macOS, and iOS and iPadOS, which can have a keyboard. */
const APPLE = /^(Mac|iPhone|iPad|iPod)/i;

/**
 * The platform whose modifier opens the palette. The user-agent data names it
 * where a browser gives it, and `navigator.platform` otherwise; iPadOS says
 * "MacIntel", which is the right answer. Without a navigator the answer is
 * the one Ctrl gives.
 */
export function paletteKeyPlatform(
  source: PlatformSource | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator,
): PaletteKeyPlatform {
  const name = source?.userAgentData?.platform ?? source?.platform ?? "";
  return APPLE.test(name) ? "apple" : "other";
}

/** The names of the shortcut on `platform`. */
export function paletteShortcutOf(
  platform: PaletteKeyPlatform,
): PaletteShortcut {
  return platform === "apple"
    ? { platform, keyShortcuts: "Meta+K", keys: "keyHelp.keys.paletteMeta" }
    : { platform, keyShortcuts: "Control+K", keys: "keyHelp.keys.paletteCtrl" };
}

/** The line Help and the hidden keyboard instructions list for the shortcut. */
export function paletteKeyHelp(shortcut: PaletteShortcut): ShippedKeyHelpEntry {
  return { keys: shortcut.keys, description: "keyHelp.map.palette" };
}
