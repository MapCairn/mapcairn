// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { isCompactViewport } from "@mapcairn/core";

/** How the map key would start, and whether that is known yet. */
export interface MapKeyStart {
  /** Whether it starts minimised. */
  readonly minimised: boolean;
  /**
   * Whether `minimised` can be kept. Before the chrome has measured, its
   * viewport is empty and the default is a guess, so it waits for the first
   * measurement unless the host has decided.
   */
  readonly settled: boolean;
}

/**
 * How the key starts: as the host chose, or else minimised on a phone in
 * either orientation (the viewport is narrower than the bottom sheet's width
 * or shorter than the side panel's height threshold) and open on a larger
 * screen.
 */
export function mapKeyStart(
  defaultMinimised: boolean | undefined,
  viewport: { readonly width: number; readonly height: number },
): MapKeyStart {
  return {
    minimised: defaultMinimised ?? isCompactViewport(viewport),
    settled: defaultMinimised !== undefined || viewport.width > 0,
  };
}
