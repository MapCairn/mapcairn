// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import chrome from "../../../../scripts/siteChrome.json";
import {
  BLOG_URL,
  DOCS_URL,
  PLAYGROUND_PATH,
  PRIVACY_PATH,
  PRODUCT_PATH,
  SITE_URL,
  SOURCE_REPOSITORY_URL,
  STORYBOOK_URL,
} from "../constants/siteConfig";
import { FOOTER_LINKS, HEADER_LINKS, headerLink } from "./siteChrome";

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

  it("names the addresses the host's own constants name", () => {
    const addresses = Object.fromEntries(
      [...chrome.header, ...chrome.footer].map(({ text, href }) => [
        text,
        href,
      ]),
    );
    expect(addresses.Playground).toBe(`${SITE_URL}${PLAYGROUND_PATH}`);
    expect(addresses.Docs).toBe(DOCS_URL);
    expect(addresses.Blog).toBe(BLOG_URL);
    expect(addresses.Storybook).toBe(STORYBOOK_URL);
    expect(addresses.GitHub).toBe(SOURCE_REPOSITORY_URL);
    expect(addresses["Privacy policy"]).toBe(`${SITE_URL}${PRIVACY_PATH}`);
  });

  it("finds a header link by its label, and fails loudly when the list has lost it", () => {
    expect(headerLink("Docs").href).toBe(DOCS_URL);
    expect(headerLink("Blog").href).toBe(BLOG_URL);
    expect(() => headerLink("Nowhere")).toThrow(/Nowhere/);
  });

  it("names the product page as the brand's target", () => {
    expect(chrome.home).toBe(`${SITE_URL}${PRODUCT_PATH}`);
  });
});
