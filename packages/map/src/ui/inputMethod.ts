// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The key code a browser reports for a key that an input method is handling. */
const COMPOSITION_KEY_CODE = 229;

/**
 * Whether an input method, such as one for Japanese, is handling the key, so
 * it is not a command. Safari ends a composition with a key whose
 * `isComposing` is already false, and the key code tells it.
 */
export function isInputMethodKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === COMPOSITION_KEY_CODE;
}
