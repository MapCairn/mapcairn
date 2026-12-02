// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UndoOffer } from "./layerTypes";
import { UNDO_TIMEOUT_MS, UndoCountdown } from "./undoCountdown";

const OFFER: UndoOffer = { ids: ["a"], group: null };
const NEWER: UndoOffer = { ids: ["b"], group: "g" };

describe("UndoCountdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets the offer go after the timeout, not before", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(expire).toHaveBeenCalledExactlyOnceWith(OFFER);
  });

  it("is not shorter than a status message's shortest stay", () => {
    expect(UNDO_TIMEOUT_MS).toBeGreaterThanOrEqual(6000);
  });

  it("waits while the offer is held and counts from the start once released", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1000);
    countdown.sync(OFFER, true);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS * 3);
    expect(expire).not.toHaveBeenCalled();
    countdown.sync(OFFER, false);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(expire).toHaveBeenCalledExactlyOnceWith(OFFER);
  });

  it("starts again for a newer offer and never lets the older one go", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1000);
    countdown.sync(NEWER, false);
    vi.advanceTimersByTime(1000);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS - 1000);
    expect(expire).toHaveBeenCalledExactlyOnceWith(NEWER);
  });

  it("stops when there is no offer", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    countdown.sync(null, false);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS * 2);
    expect(expire).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("holds nothing after dispose", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    countdown.dispose();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(UNDO_TIMEOUT_MS * 2);
    expect(expire).not.toHaveBeenCalled();
  });

  it("does not arm after dispose", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.dispose();
    countdown.sync(OFFER, false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps one timer for the same offer synced twice", () => {
    const expire = vi.fn();
    const countdown = new UndoCountdown(expire);
    countdown.sync(OFFER, false);
    countdown.sync(OFFER, false);
    expect(vi.getTimerCount()).toBe(1);
  });
});
