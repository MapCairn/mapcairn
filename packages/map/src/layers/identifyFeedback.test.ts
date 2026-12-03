// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createIdentifyFeedback,
  IDENTIFY_FEEDBACK_MS,
} from "./identifyFeedback";

describe("createIdentifyFeedback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says to show the line only once the lookup has run for the delay, and tells its listeners", () => {
    const feedback = createIdentifyFeedback();
    const listener = vi.fn();
    feedback.subscribe(listener);

    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS - 1);
    expect(feedback.getSnapshot()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(feedback.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("shows nothing for a lookup that ends in time, and starts over for the next", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS - 1);
    feedback.set(false);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);
    expect(feedback.getSnapshot()).toBe(false);

    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS - 1);

    expect(feedback.getSnapshot()).toBe(false);
  });

  it("hides the line at once when the lookup ends, and says so", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);
    const listener = vi.fn();
    feedback.subscribe(listener);

    feedback.set(false);

    expect(feedback.getSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not start the delay again when told what it already knows", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS - 100);

    feedback.set(true);
    vi.advanceTimersByTime(100);

    expect(feedback.getSnapshot()).toBe(true);
  });

  it("stops listening for a listener that left", () => {
    const feedback = createIdentifyFeedback();
    const listener = vi.fn();
    feedback.subscribe(listener)();

    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);

    expect(listener).not.toHaveBeenCalled();
  });

  it("drops a pending delay when it is disposed", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);

    feedback.dispose();
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);

    expect(feedback.getSnapshot()).toBe(false);
  });

  it("starts the delay afresh when told of the same lookup after it was disposed", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);
    feedback.dispose();

    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);

    expect(feedback.getSnapshot()).toBe(true);
  });

  it("hides a line that was showing when it is disposed", () => {
    const feedback = createIdentifyFeedback();
    feedback.set(true);
    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);

    feedback.dispose();

    expect(feedback.getSnapshot()).toBe(false);
  });
});
