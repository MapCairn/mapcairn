// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import chrome from "../../../../scripts/siteChrome.json";
import { FOOTER_LINKS, HEADER_LINKS } from "./siteChrome";

describe("the shared chrome", () => {
  it("offers the header links of scripts/siteChrome.json, in its order and with its labels", () => {
    expect(HEADER_LINKS.map(({ text }) => text)).toEqual(
      chrome.header.map(({ text }) => text),
    );
  });

  it("offers the footer links of scripts/siteChrome.json, in its order and with its labels", () => {
    expect(FOOTER_LINKS.map(({ text }) => text)).toEqual(
      chrome.footer.map(({ text }) => text),
    );
  });

  it("writes a page of this site as its path and every other page as its address", () => {
    const hrefs = [...HEADER_LINKS, ...FOOTER_LINKS].map(({ href }) => href);
    expect(HEADER_LINKS.find(({ text }) => text === "Playground")?.href).toBe(
      "/map",
    );
    expect(
      FOOTER_LINKS.find(({ text }) => text === "Privacy policy")?.href,
    ).toBe("/privacy");
    expect(
      hrefs.filter(
        (href) =>
          new URL(href, "https://base.invalid").origin ===
          "https://mapcairn.org",
      ),
    ).toEqual([]);
  });

  it("has a blog link in the header and the footer, on the documentation site", () => {
    for (const links of [HEADER_LINKS, FOOTER_LINKS]) {
      expect(links.find(({ text }) => text === "Blog")?.href).toBe(
        "https://docs.mapcairn.org/blog/",
      );
    }
  });

  it("links the same addresses in the header and the footer under the same label", () => {
    for (const { text, href } of HEADER_LINKS) {
      const footer = FOOTER_LINKS.find((link) => link.text === text);
      if (footer) {
        expect(footer.href).toBe(href);
      }
    }
  });
});
