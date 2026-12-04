// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { describeServerError } from "./serverErrors";

describe("describeServerError", () => {
  it("gives an Error's stack, so the log names where it came from", () => {
    const error = new Error("boom");

    expect(describeServerError(error)).toBe(error.stack);
  });

  it("gives an Error's message when it has no stack", () => {
    const error = new Error("boom");
    error.stack = undefined;

    expect(describeServerError(error)).toBe("Error: boom");
  });

  it("gives any other value as JSON text, never [object Object]", () => {
    expect(describeServerError({ reason: "x" })).toBe('{"reason":"x"}');
    expect(describeServerError("plain")).toBe("plain");
  });

  it("never throws on a value JSON cannot hold", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    expect(describeServerError(circular)).toBe("[object Object]");
    expect(describeServerError(10n)).toBe("10");
    expect(describeServerError(undefined)).toBe("undefined");
  });
});
