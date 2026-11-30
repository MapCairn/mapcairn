// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import type { DirectionsState } from "./directionsSession";
import { resultShown, revealResult } from "./resultReveal";

describe("resultShown", () => {
  it("is true when a result or a failure is on show, because both appear below the buttons", () => {
    expect(resultShown({ status: "done", result: {} as never })).toBe(true);
    expect(
      resultShown({ status: "error", request: "route", kind: "network" }),
    ).toBe(true);
  });

  it.each<DirectionsState>([
    { status: "idle" },
    { status: "loading", request: "route" },
  ])("is false while %j", (state) => {
    expect(resultShown(state)).toBe(false);
  });
});

describe("revealResult", () => {
  it("scrolls the result to the start of the scroll box, smoothly", () => {
    const scrollIntoView = vi.fn();
    revealResult({ scrollIntoView }, false);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      block: "start",
      behavior: "smooth",
    });
  });

  it("jumps, without animation, for a person who prefers reduced motion", () => {
    const scrollIntoView = vi.fn();
    revealResult({ scrollIntoView }, true);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      block: "start",
      behavior: "auto",
    });
  });

  it("does nothing before the result is drawn, or where the browser cannot scroll", () => {
    expect(() => revealResult(null, false)).not.toThrow();
    expect(() => revealResult({}, false)).not.toThrow();
  });
});
