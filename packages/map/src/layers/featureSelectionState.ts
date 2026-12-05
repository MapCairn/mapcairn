// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FeatureRef } from "@mapcairn/core";
import type { SelectedEntry } from "./selectionResolve";

/** The selected set as the ui shows it, and every action on it, as `createFeatureSelectionReader` reads it from a `SelectionSession`. */
export interface FeatureSelectionState {
  /** The selected references in selection order, each resolved against the layers (see {@link SelectedEntry}). */
  readonly entries: readonly SelectedEntry[];
  /** The most references the store holds. */
  readonly limit: number;
  /** Whether select mode is on. It is only a flag: nothing here reads it. */
  readonly selecting: boolean;
  /** Turns select mode on or off. */
  setSelecting(selecting: boolean): void;
  /** Selects the feature, or deselects it when it is selected. */
  toggle(ref: FeatureRef): void;
  /**
   * Selects the references that are not yet selected and belong to a feed
   * layer. The store refuses the whole batch when it would pass its limit.
   */
  add(refs: readonly FeatureRef[]): void;
  /** Deselects the references that are selected. Always allowed. */
  remove(refs: readonly FeatureRef[]): void;
  /** Empties the selection. */
  clear(): void;
}
