// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { vi } from "vitest";

/** Animation frames a test steps by hand. */
export interface HeldFrames {
  /** How many frames are waiting. */
  readonly pending: () => number;
  /** Runs the frames that are waiting, once each, and not the ones they ask for. */
  readonly step: () => void;
  /** Gives the real frame functions back. */
  readonly restore: () => void;
}

/**
 * Holds `requestAnimationFrame` so a test says when a frame passes. Test
 * support: call `restore` after the test.
 */
export function holdFrames(): HeldFrames {
  const waiting = new Map<number, FrameRequestCallback>();
  let next = 0;
  const request = vi
    .spyOn(globalThis, "requestAnimationFrame")
    .mockImplementation((callback) => {
      next += 1;
      waiting.set(next, callback);
      return next;
    });
  const cancel = vi
    .spyOn(globalThis, "cancelAnimationFrame")
    .mockImplementation((id) => {
      waiting.delete(id);
    });
  return {
    pending: () => waiting.size,
    step: () => {
      const due = [...waiting.values()];
      waiting.clear();
      for (const callback of due) {
        callback(0);
      }
    },
    restore: () => {
      request.mockRestore();
      cancel.mockRestore();
    },
  };
}
