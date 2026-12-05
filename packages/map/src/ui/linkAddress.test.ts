// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { isHostLink, isSitePath, isWebAddress } from "./linkAddress";

describe("isWebAddress", () => {
  it.each(["https://example.org/about", "http://example.org"])(
    "accepts %s",
    (href) => {
      expect(isWebAddress(href)).toBe(true);
    },
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "mailto:a@example.org",
    "/about",
    "about",
    "",
  ])("refuses %j", (href) => {
    expect(isWebAddress(href)).toBe(false);
  });
});

describe("isSitePath", () => {
  it.each(["/", "/about", "/privacy#top"])("accepts %s", (href) => {
    expect(isSitePath(href)).toBe(true);
  });

  it.each([
    "//example.org",
    "/\\example.org",
    "/\t/example.org",
    "/\r/example.org",
    "/\n/example.org",
    "/about\u0000",
    "https://example.org",
    "about",
    "",
  ])("refuses %j", (href) => {
    expect(isSitePath(href)).toBe(false);
  });
});

describe("isHostLink", () => {
  it.each(["https://example.org/about", "http://example.org", "/about", "/"])(
    "accepts %s",
    (href) => {
      expect(isHostLink(href)).toBe(true);
    },
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "mailto:a@example.org",
    "//example.org",
    "/\t/example.org",
    "about",
    "",
  ])("refuses %j", (href) => {
    expect(isHostLink(href)).toBe(false);
  });
});
