// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Runs `run` once `count` (at least one) animation frames have passed. A change to the
 * interface is drawn in one frame and measured in the next, so work that
 * reads where the interface rests waits for both.
 *
 * @returns A function that cancels the call, which does nothing once it has run.
 */
export function afterFrames(count: number, run: () => void): () => void {
  let frame = 0;
  let waiting = 0;
  const step = (): void => {
    frame += 1;
    waiting = requestAnimationFrame(frame < count ? step : run);
  };
  step();
  return () => cancelAnimationFrame(waiting);
}
