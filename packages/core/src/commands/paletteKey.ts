// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapKeyEvent } from "../keyboard";

/**
 * The platform whose modifier opens the palette: Command on Apple platforms,
 * Ctrl everywhere else. Core reads no `navigator`, so the caller says which.
 *
 * @internal
 */
export type PaletteKeyPlatform = "apple" | "other";

/**
 * A key event as the palette's shortcut reads it: the map's key event plus
 * the flag a `KeyboardEvent` sets during IME composition.
 *
 * @internal
 */
export interface PaletteKeyEvent extends MapKeyEvent {
  /** Whether an input method is composing text, as `KeyboardEvent.isComposing`. */
  readonly isComposing?: boolean;
}

/**
 * Whether a key press opens the command palette: Command and K on an Apple
 * platform, Ctrl and K elsewhere, with no other modifier and not while an
 * input method is composing.
 *
 * @internal
 */
export function isPaletteKey(
  event: PaletteKeyEvent,
  platform: PaletteKeyPlatform,
): boolean {
  if (event.isComposing === true || event.shiftKey || event.altKey) {
    return false;
  }
  if (event.key.toLowerCase() !== "k") {
    return false;
  }
  return platform === "apple"
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
}
