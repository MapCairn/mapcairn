// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DEFAULT_SELECTION_LIMIT,
  type FeatureRef,
  type FeatureSelection,
  featureRefKey,
} from "../ports/selection";

/** Options for {@link createMemoryFeatureSelection}. */
export interface MemoryFeatureSelectionOptions {
  /**
   * The most references it holds: a whole number of at least zero. Defaults to
   * {@link DEFAULT_SELECTION_LIMIT}.
   */
  readonly limit?: number;
}

/**
 * An in-memory selection and the way to change it from outside, past its
 * limit, that the fake `MemoryFeatureSelection` offers a test. Not exported
 * from the package.
 */
export interface MemorySelectionParts {
  /** The store itself. */
  readonly selection: FeatureSelection;
  /** Makes the set exactly `refs`, without their duplicates and whatever the limit. */
  readonly replaceExternally: (refs: readonly FeatureRef[]) => void;
}

/** The references without repeats, in order, as frozen copies of their two ids. */
function uniqueRefs(refs: readonly FeatureRef[]): readonly FeatureRef[] {
  const seen = new Set<string>();
  const unique: FeatureRef[] = [];
  for (const { layerId, featureId } of refs) {
    const ref = Object.freeze({ layerId, featureId });
    const key = featureRefKey(ref);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(ref);
    }
  }
  return unique;
}

function sameSequence(
  left: readonly FeatureRef[],
  right: readonly FeatureRef[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (ref, index) =>
        featureRefKey(ref) === featureRefKey(right[index] as FeatureRef),
    )
  );
}

function checkedLimit(limit: number): number {
  if (!Number.isInteger(limit) || limit < 0) {
    throw new RangeError(
      `A selection limit must be a whole number of at least zero, not ${limit}.`,
    );
  }
  return limit;
}

/**
 * Builds the in-memory store behind {@link createMemoryFeatureSelection} and
 * the fake, with the outside way in that only the fake exposes.
 */
export function createMemorySelectionParts(
  options: MemoryFeatureSelectionOptions = {},
): MemorySelectionParts {
  const limit = checkedLimit(options.limit ?? DEFAULT_SELECTION_LIMIT);
  let refs: readonly FeatureRef[] = Object.freeze([]);
  const listeners = new Set<() => void>();

  function publish(next: readonly FeatureRef[]): void {
    if (sameSequence(refs, next)) {
      return;
    }
    refs = Object.freeze(next);
    for (const listener of [...listeners]) {
      listener();
    }
  }

  const selection: FeatureSelection = {
    limit,
    getState: () => refs,
    subscribe(listener) {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    add(added) {
      const held = new Set(refs.map(featureRefKey));
      const fresh = uniqueRefs(added).filter(
        (ref) => !held.has(featureRefKey(ref)),
      );
      if (fresh.length === 0 || refs.length + fresh.length > limit) {
        return;
      }
      publish([...refs, ...fresh]);
    },
    remove(removed) {
      const dropped = new Set(removed.map(featureRefKey));
      publish(refs.filter((ref) => !dropped.has(featureRefKey(ref))));
    },
    replace(next) {
      const unique = uniqueRefs(next);
      if (unique.length > limit) {
        return;
      }
      publish(unique);
    },
    clear() {
      publish([]);
    },
  };

  return {
    selection,
    replaceExternally: (next) => publish(uniqueRefs(next)),
  };
}

/**
 * The SDK's in-memory {@link FeatureSelection}, for a host that keeps the set
 * of selected features only while the page is open. A host that wants the set
 * kept elsewhere, such as on a server, supplies its own store instead.
 *
 * It follows every rule of the port. Its `getState` and `subscribe` work when
 * taken off the object. A change tells the listeners that were subscribed when
 * it began, so a listener that an earlier one unsubscribes during the same
 * change is still told once, which `useSyncExternalStore` tolerates. A
 * listener that throws stops the listeners after it, and its error leaves the
 * call that changed the set.
 *
 * @throws `RangeError` when `limit` is not a whole number of at least zero.
 */
export function createMemoryFeatureSelection(
  options: MemoryFeatureSelectionOptions = {},
): FeatureSelection {
  return createMemorySelectionParts(options).selection;
}
