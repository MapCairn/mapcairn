// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Matches `{name}`, with the isolate controls a right-to-left catalogue puts
 * around a substituted value (U+2068 before, U+2069 after) when the value was
 * a placeholder of its own.
 */
const SLOT = /⁨?\{(\w+)\}⁩?/;

/** A run of a sentence's own text. */
export interface TextPart {
  readonly text: string;
}

/** The place of one `{name}` slot. */
export interface SlotPart {
  readonly slot: string;
}

/** One piece of a sentence split by {@link slotParts}. */
export type SentencePart = TextPart | SlotPart;

/**
 * Splits `text` around its `{name}` slots, so a value in a sentence can be an
 * element of its own, such as an isolate, in a Lit template. The
 * isolate controls around a slot are dropped, because the element isolates
 * the value itself. Text and slots alternate, starting and ending with text
 * (empty when a slot is first or last). Get `text` from the catalogue by
 * passing each slot's own placeholder as its parameter, for example
 * `t("tools.directions.leg", { distance: "{distance}" })`.
 *
 * @internal
 */
export function slotParts(text: string): SentencePart[] {
  // `split` with one capture group alternates text and slot names.
  return text
    .split(SLOT)
    .map((part, index) => (index % 2 === 0 ? { text: part } : { slot: part }));
}
