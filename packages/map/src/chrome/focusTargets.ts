// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTarget } from "@mapcairn/core";

/** The controls focus can return to when a surface closes. */
export type FocusName = FocusTarget;

/** The controls that open surfaces, as {@link createFocusTargets} keeps them. */
export interface FocusTargets {
  /** Remembers the control under a name, or forgets the name when given null. */
  register(name: FocusName, element: HTMLElement | null): void;
  /**
   * Focuses the control registered under `name`, or the map region when the
   * name is null or the control is no longer in the document.
   */
  restore(name: FocusName | null): void;
  /** The control registered under `name` while it is in the document, else null. */
  element(name: FocusName): HTMLElement | null;
}

/**
 * Remembers the elements that open surfaces, so closing a surface can put
 * focus back on the control that opened it, or on the map when that control is
 * gone. It has no framework, and each function works on its own. Safari does
 * not focus buttons on click, so focus is always moved with an explicit
 * `focus()` call.
 *
 * @param focusMap Focuses the map region, asked for as it is needed.
 */
export function createFocusTargets(focusMap: () => void): FocusTargets {
  const elements = new Map<FocusName, HTMLElement>();
  const element = (name: FocusName): HTMLElement | null => {
    const found = elements.get(name);
    return found?.isConnected ? found : null;
  };
  return {
    register(name, target) {
      if (target) {
        elements.set(name, target);
      } else {
        elements.delete(name);
      }
    },
    restore(name) {
      const found = name ? element(name) : null;
      if (found) {
        found.focus();
        return;
      }
      focusMap();
    },
    element,
  };
}
