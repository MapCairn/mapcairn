// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { embeddedFunction } from "./embeddedFunction";

describe("embeddedFunction", () => {
  it("keeps the name the function was written with", () => {
    function resolveTheme(a: string): string {
      return a;
    }
    expect(embeddedFunction(resolveTheme, "resolveTheme")).toBe(
      resolveTheme.toString(),
    );
  });

  it("gives back the written name when a bundler renamed the function", () => {
    const renamed = function resolveTheme$1(a: string): string {
      return a;
    };
    const minified = function e(a: string): string {
      return a;
    };
    expect(embeddedFunction(renamed, "resolveTheme")).toBe(
      renamed.toString().replace("resolveTheme$1", "resolveTheme"),
    );
    expect(embeddedFunction(minified, "resolveTheme")).toMatch(
      /^function resolveTheme\(a\)/,
    );
  });

  it("refuses a function that is not a plain declaration or expression", () => {
    expect(() => embeddedFunction((a: string) => a, "resolveTheme")).toThrow(
      /function/,
    );
  });
});
