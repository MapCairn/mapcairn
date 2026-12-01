// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { heldWhile } from "../../lit/heldWhile";

/** How long the scale bar stays after the zoom last changed before it fades. */
export const SCALE_BAR_IDLE_MS = 2000;

/** What the fade is told. */
export interface ScaleFadeInputs {
  /** Whether the bar may fade at all just now. */
  readonly canFade: boolean;
  readonly zoom: number;
}

/** When the scale bar is idle, and so faded. */
export interface ScaleFade {
  /** Whether the bar may fade and its zoom has had its idle delay. */
  readonly idle: boolean;
  update(inputs: ScaleFadeInputs): void;
  /** Calls the wait off. The next `update` starts it again if it is wanted. */
  dispose(): void;
}

/**
 * The scale bar's wait, with no DOM: it is idle {@link SCALE_BAR_IDLE_MS} after
 * the zoom last changed, but never while it may not fade.
 *
 * @param changed Called when the delay ends, which `idle` follows.
 */
export function createScaleFade(changed: () => void): ScaleFade {
  let inputs: ScaleFadeInputs | undefined;
  let idleAtZoom: number | undefined;
  const wait = heldWhile();
  return {
    get idle() {
      return inputs?.canFade === true && inputs.zoom === idleAtZoom;
    },
    update(next) {
      inputs = next;
      const { canFade, zoom } = next;
      wait.sync(canFade ? zoom : null, () => {
        const timer = setTimeout(() => {
          idleAtZoom = zoom;
          changed();
        }, SCALE_BAR_IDLE_MS);
        return () => {
          clearTimeout(timer);
        };
      });
    },
    dispose() {
      wait.stop();
    },
  };
}
