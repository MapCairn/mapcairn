// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, it } from "vitest";
import chrome from "../../../scripts/siteChrome.json";
import { FOOTER_LINKS } from "./footerLinks";
import { LLMS_FILE } from "./markdownLinks";
import { BASE_URL, HOST_ORIGIN } from "./siteConfig";

it("starts with the shared footer links, in their order and with their labels", () => {
  expect(
    FOOTER_LINKS.slice(0, chrome.footer.length).map(({ text }) => text),
  ).toEqual(chrome.footer.map(({ text }) => text));
});

it("adds only the sponsor page and the index of Markdown copies, after the shared ones", () => {
  expect(
    FOOTER_LINKS.slice(chrome.footer.length).map(({ text }) => text),
  ).toEqual(["Sponsor MapCairn", "LLMs"]);
  expect(FOOTER_LINKS.at(-1)?.href).toBe(`${BASE_URL}${LLMS_FILE}`);
});

it("links the reference site's pages by full address and this site's pages by path", () => {
  const hrefs = Object.fromEntries(
    FOOTER_LINKS.map(({ text, href }) => [text, href]),
  );
  expect(hrefs["Try the playground"]).toBe(`${HOST_ORIGIN}/map`);
  expect(hrefs["Privacy policy"]).toBe(`${HOST_ORIGIN}/privacy`);
  expect(hrefs.Blog).toBe(`${BASE_URL}blog/`);
  expect(hrefs.Documentation).toBe(BASE_URL);
  expect(hrefs["Licence guide"]).toBe(`${BASE_URL}guides/licence/`);
});
