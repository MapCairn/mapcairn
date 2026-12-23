// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { isCompactViewport } from "@mapcairn/core";

/** How the map key would start, and whether that is known yet. */
export interface MapKeyStart {
  /** Whether it starts minimized. */
  readonly minimized: boolean;
  /**
   * Whether `minimized` can be kept. Before the chrome has measured, its
   * viewport is empty and the default is a guess, so it waits for the first
   * measurement unless the host has decided.
   */
  readonly settled: boolean;
}

/**
 * How the key starts: as the host chose, or else minimized on a phone in
 * either orientation (the viewport is narrower than the bottom sheet's width
 * or shorter than the side panel's height threshold) and open on a larger
 * screen.
 */
export function mapKeyStart(
  defaultMinimized: boolean | undefined,
  viewport: { readonly width: number; readonly height: number },
): MapKeyStart {
  return {
    minimized: defaultMinimized ?? isCompactViewport(viewport),
    settled: defaultMinimized !== undefined || viewport.width > 0,
  };
}
