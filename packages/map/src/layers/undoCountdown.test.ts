// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UndoOffer } from "./layerTypes";
import { startUndoCountdown, UNDO_TIMEOUT_MS } from "./undoCountdown";

const OFFER: UndoOffer = { ids: ["a"], group: null };

describe("startUndoCountdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets the offer go once after the timeout, not before", () => {
    const expire = vi.fn();
    startUndoCountdown(OFFER, expire);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS * 2);
    expect(expire).toHaveBeenCalledExactlyOnceWith(OFFER);
  });

  it("is not shorter than a status message's shortest stay", () => {
    expect(UNDO_TIMEOUT_MS).toBeGreaterThanOrEqual(6000);
  });

  it("lets nothing go once cancelled, and leaves no timer", () => {
    const expire = vi.fn();
    const cancel = startUndoCountdown(OFFER, expire);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1);
    cancel();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS * 2);
    expect(expire).not.toHaveBeenCalled();
  });
});
