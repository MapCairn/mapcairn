// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startWaitLimit } from "./waitLimit";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("startWaitLimit", () => {
  it("says once that the wait lasted too long, and logs it", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const onTooLong = vi.fn();

    startWaitLimit(5_000, onTooLong);
    vi.advanceTimersByTime(4_999);
    expect(onTooLong).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(60_000);

    expect(onTooLong).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      "MapCairn gave up on part of its interface after 5000 ms.",
    );
  });

  it("says nothing once it is stopped", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const onTooLong = vi.fn();

    const stop = startWaitLimit(5_000, onTooLong);
    stop();
    vi.advanceTimersByTime(60_000);

    expect(onTooLong).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
