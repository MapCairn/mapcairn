// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { resolveLanguage } from "./resolveLanguage";

const OFFERED = ["en-US", "af"];

describe("resolveLanguage", () => {
  it("returns an offered choice, whatever the browser asks for", () => {
    expect(resolveLanguage("af", OFFERED, ["en-US"], "en-US")).toBe("af");
    expect(resolveLanguage("en-US", OFFERED, ["af"], "en-US")).toBe("en-US");
  });

  it("matches a choice without regard to case, returning the offered spelling", () => {
    expect(resolveLanguage("EN-us", OFFERED, [], "af")).toBe("en-US");
  });

  it("ignores a choice the host does not offer and follows the browser", () => {
    expect(resolveLanguage("fr", OFFERED, ["af"], "en-US")).toBe("af");
  });

  it("does not match a choice by language subtag alone", () => {
    expect(resolveLanguage("af-ZA", ["af"], [], "en-US")).toBe("en-US");
  });

  it("follows the browser when there is no choice, taking the first offered language in its order", () => {
    expect(resolveLanguage(null, OFFERED, ["fr", "af", "en-US"], "en-US")).toBe(
      "af",
    );
    expect(resolveLanguage(null, OFFERED, ["en-US", "af"], "af")).toBe("en-US");
  });

  it("matches a regional browser tag to an offered language subtag", () => {
    expect(resolveLanguage(null, OFFERED, ["af-ZA"], "en-US")).toBe("af");
    expect(resolveLanguage(null, OFFERED, ["en-ZA"], "af")).toBe("en-US");
  });

  it("prefers an exact tag to a subtag match in the same position", () => {
    expect(resolveLanguage(null, ["en-US", "en-US"], ["en-US"], "en-US")).toBe(
      "en-US",
    );
  });

  it("keeps the browser's order over a better match later in the list", () => {
    expect(resolveLanguage(null, OFFERED, ["en-ZA", "af"], "af")).toBe("en-US");
  });

  it("returns the fallback when nothing is offered or the browser lists none", () => {
    expect(resolveLanguage(null, OFFERED, [], "en-US")).toBe("en-US");
    expect(resolveLanguage(null, OFFERED, ["fr", "de-CH"], "en-US")).toBe(
      "en-US",
    );
    expect(resolveLanguage(null, [], ["af"], "en-US")).toBe("en-US");
  });
});
