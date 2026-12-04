// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { jsonLdText } from "./jsonLd";

describe("jsonLdText", () => {
  it("is JSON a crawler reads back to the same value", () => {
    const value = { "@context": "https://schema.org", name: "MapCairn", n: 1 };
    expect(JSON.parse(jsonLdText(value))).toEqual(value);
  });

  it("cannot close the script element, whatever the data holds", () => {
    const text = jsonLdText({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toMatch(/<\/script/i);
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({
      name: "</script><script>alert(1)</script>",
    });
  });

  it("escapes > and & as well, so no sequence in it can be read as markup", () => {
    const text = jsonLdText({ a: "-->&amp;" });
    expect(text).not.toMatch(/[<>&]/);
    expect(JSON.parse(text)).toEqual({ a: "-->&amp;" });
  });

  it("escapes the line and paragraph separators", () => {
    const text = jsonLdText({ a: "x\u2028y\u2029z" });
    expect(text).not.toContain("\u2028");
    expect(text).not.toContain("\u2029");
    expect(JSON.parse(text)).toEqual({ a: "x\u2028y\u2029z" });
  });

  it("escapes the characters in a key as well as in a value", () => {
    expect(jsonLdText({ "<k>": 1 })).not.toContain("<");
  });
});
