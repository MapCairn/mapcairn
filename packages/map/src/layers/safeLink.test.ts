// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { safeLink } from "./safeLink";

describe("safeLink", () => {
  it("passes an https address, written as the URL class writes it", () => {
    expect(safeLink("https://example.test/a b")).toBe(
      "https://example.test/a%20b",
    );
  });

  it.each([
    ["http", "http://example.test/"],
    ["a script", "javascript:alert(1)"],
    ["data", "data:text/html,x"],
    ["a protocol-relative address", "//example.test/"],
    ["a relative path", "/gauge"],
    ["text that is not an address", "not an address"],
    ["an empty string", ""],
  ])("refuses %s", (_why, value) => {
    expect(safeLink(value)).toBeNull();
  });

  it.each([
    ["a number", 4],
    ["null", null],
    ["undefined", undefined],
    ["an object", { href: "https://example.test/" }],
  ])("refuses %s, which is not text", (_why, value) => {
    expect(safeLink(value)).toBeNull();
  });
});
