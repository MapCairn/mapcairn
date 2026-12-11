// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayerFeature } from "../ports/layers";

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

/**
 * The features with every id unique: a feature that repeats an id of an
 * earlier one gets {@link joinedId} for the first `n` from 1 that is unused,
 * in `id` and in `fields.id`. Nothing else changes, so an answer whose ids are
 * unique comes back as it is.
 */
export function withUniqueIds(
  features: readonly LayerFeature[],
): LayerFeature[] {
  const seen = new Set(features.map((feature) => feature.id));
  const used = new Set<string>();
  return features.map((feature) => {
    if (!used.has(feature.id)) {
      used.add(feature.id);
      return feature;
    }
    let n = 1;
    while (seen.has(joinedId(n, feature.id))) {
      n += 1;
    }
    const id = joinedId(n, feature.id);
    seen.add(id);
    used.add(id);
    return { ...feature, id, fields: { ...feature.fields, id } };
  });
}
