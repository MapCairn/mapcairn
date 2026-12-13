// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceFeatureDeselected,
  announceFeatureSelected,
  announceFeaturesDeselected,
  announceFeaturesSelected,
  announceSelectionCleared,
  announceSelectionFull,
  type FeatureRef,
  featureRefKey,
  type Message,
} from "@mapcairn/core";
import type { AnnounceOptions } from "../ui/LiveRegion";

/**
 * Every selection message reports the outcome of something the person did, so
 * it is kept: an unrelated message that follows within the throttle window
 * (a zoom level, a layer's status) does not replace it.
 */
const POLITE: AnnounceOptions = { priority: "polite", keep: true };
const ASSERTIVE: AnnounceOptions = { priority: "assertive", keep: true };

/** What to say about one change to the selection, and how urgently. */
export interface SelectionAnnouncement {
  readonly message: Message;
  readonly options: AnnounceOptions;
}

/** The title to say for a reference, or null when it has none to give (it is not shown). */
export type TitleOf = (ref: FeatureRef) => string | null;

function keysOf(refs: readonly FeatureRef[]): ReadonlySet<string> {
  return new Set(refs.map(featureRefKey));
}

/** The references of `refs` whose keys are not in `held`. */
function missingFrom(
  held: ReadonlySet<string>,
  refs: readonly FeatureRef[],
): readonly FeatureRef[] {
  return refs.filter((ref) => !held.has(featureRefKey(ref)));
}

/**
 * What an addition did, from the set before and after it: one message with
 * the new total when something was added, naming the feature when exactly one
 * was and it has a title. When nothing was added but `requested` held a
 * reference that was not already selected, the store refused the batch for
 * its `limit`, which is announced assertively, as a refused import is, so a
 * later polite message cannot replace it. When every reference was already
 * selected nothing changed, and nothing is said.
 */
export function addedAnnouncement(
  requested: readonly FeatureRef[],
  before: readonly FeatureRef[],
  after: readonly FeatureRef[],
  limit: number,
  titleOf: TitleOf,
): SelectionAnnouncement | null {
  const held = keysOf(before);
  const added = missingFrom(held, after);
  if (added.length === 0) {
    return missingFrom(held, requested).length > 0
      ? {
          message: announceSelectionFull(limit),
          options: ASSERTIVE,
        }
      : null;
  }
  const [only] = added;
  const title = added.length === 1 && only ? titleOf(only) : null;
  return {
    message:
      title === null
        ? announceFeaturesSelected(added.length, after.length)
        : announceFeatureSelected(title, after.length),
    options: POLITE,
  };
}

/** What a removal did, from the set before and after it: one message with the new total, or null when nothing was removed. */
export function removedAnnouncement(
  before: readonly FeatureRef[],
  after: readonly FeatureRef[],
  titleOf: TitleOf,
): SelectionAnnouncement | null {
  const removed = missingFrom(keysOf(after), before);
  if (removed.length === 0) {
    return null;
  }
  const [only] = removed;
  const title = removed.length === 1 && only ? titleOf(only) : null;
  return {
    message:
      title === null
        ? announceFeaturesDeselected(removed.length, after.length)
        : announceFeatureDeselected(title, after.length),
    options: POLITE,
  };
}

/** What emptying the set did: "Selection cleared.", or null when it was already empty. */
export function clearedAnnouncement(
  before: readonly FeatureRef[],
): SelectionAnnouncement | null {
  return before.length === 0
    ? null
    : { message: announceSelectionCleared(), options: POLITE };
}
