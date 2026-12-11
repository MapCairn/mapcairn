// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The character that starts every id the SDK makes, and that a provider's id is escaped with. */
const MARK = "~";

/** The id of a feature that has none: the mark and its position in the answer. */
export function positionId(position: number): string {
  return `${MARK}${position}`;
}

/** A provider's id as a feature id: unchanged, or with one more mark when it starts with one. */
export function providerId(id: string): string {
  return id.startsWith(MARK) ? `${MARK}${id}` : id;
}

/** The id for a different feature that shares `id` with one already kept: the mark, `n` and the mark before it. */
export function joinedId(n: number, id: string): string {
  return `${MARK}${n}${MARK}${id}`;
}
