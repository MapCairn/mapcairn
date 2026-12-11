// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeatureRef, FeatureSelection } from "../ports/selection";
import {
  createMemorySelectionParts,
  type MemoryFeatureSelectionOptions,
  type MemorySelectionParts,
} from "../selection/memoryFeatureSelection";

/**
 * The fake {@link FeatureSelection}: the store that
 * {@link createMemoryFeatureSelection} makes, with one more way in for a
 * test. A host uses `createMemoryFeatureSelection`, not this class.
 *
 * How to script it: pass `limit` to change how many references it holds, and
 * call `replaceExternally` to change the set from outside, as a host does when
 * it hydrates a saved set or restores one after a failed save. Its
 * `getState` and `subscribe` are arrow properties, so they work unbound.
 *
 * Beta: how a test scripts a selection may still change while the selection
 * interface is built (#49).
 *
 * @beta
 */
export class MemoryFeatureSelection implements FeatureSelection {
  /** The most references it holds. An `add` or `replace` that would pass it changes nothing. */
  readonly limit: number;
  readonly #parts: MemorySelectionParts;

  constructor(options: MemoryFeatureSelectionOptions = {}) {
    this.#parts = createMemorySelectionParts(options);
    this.limit = this.#parts.selection.limit;
  }

  /** The references held, in order. The same array is returned until the set changes. */
  readonly getState = (): readonly FeatureRef[] =>
    this.#parts.selection.getState();

  /** Calls the listener after the set changes. Returns the function that unsubscribes. */
  readonly subscribe = (listener: () => void): (() => void) =>
    this.#parts.selection.subscribe(listener);

  /** Appends the references it does not already hold. Changes nothing if that would pass the limit. */
  add(refs: readonly FeatureRef[]): void {
    this.#parts.selection.add(refs);
  }

  /** Drops the references that are held. Others are ignored. */
  remove(refs: readonly FeatureRef[]): void {
    this.#parts.selection.remove(refs);
  }

  /** Makes the set exactly these references, without duplicates. Changes nothing if there are more than the limit. */
  replace(refs: readonly FeatureRef[]): void {
    this.#parts.selection.replace(refs);
  }

  /** Empties the set. */
  clear(): void {
    this.#parts.selection.clear();
  }

  /**
   * Makes the set exactly `refs`, without their duplicates and whatever the
   * limit, and tells the subscribers once if that changed it. For a test to
   * script a change from outside the ui.
   */
  replaceExternally(refs: readonly FeatureRef[]): void {
    this.#parts.replaceExternally(refs);
  }
}
