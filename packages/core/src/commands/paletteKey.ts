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
  /** The physical key, as `KeyboardEvent.code`, which names the same position on every layout. */
  readonly code?: string;
}

const LATIN_LETTER = /^[a-z]$/i;

/**
 * Whether the press is the K key: the letter itself, or, when the layout's
 * key for that position is not a Latin letter (Cyrillic, Arabic), its
 * position. A layout that puts another Latin letter there has moved K
 * elsewhere, so it is not taken. An event with no key (a browser's autofill
 * sends one) is not K.
 */
function isK({ key, code }: PaletteKeyEvent): boolean {
  if (typeof key !== "string") {
    return false;
  }
  return (
    key.toLowerCase() === "k" || (!LATIN_LETTER.test(key) && code === "KeyK")
  );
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
  if (!isK(event)) {
    return false;
  }
  return platform === "apple"
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
}
