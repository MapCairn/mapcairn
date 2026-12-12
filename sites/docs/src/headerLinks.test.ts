// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, it } from "vitest";
import chrome from "../../../scripts/siteChrome.json";
import { ariaCurrentFor, HEADER_LINKS, HOME_HREF } from "./headerLinks";
import {
  BASE_URL,
  HOST_ORIGIN,
  REPOSITORY_URL,
  SITE_ORIGIN,
  STORYBOOK_URL,
} from "./siteConfig";

it("has the shared header links, in their order and with their labels", () => {
  expect(HEADER_LINKS.map(({ text }) => text)).toEqual(
    chrome.header.map(({ text }) => text),
  );
});

it("links a page of the reference site by its full address and a page of this site by its path", () => {
  const hrefs = Object.fromEntries(
    HEADER_LINKS.map(({ text, href }) => [text, href]),
  );
  expect(hrefs.Playground).toBe(`${HOST_ORIGIN}/map`);
  expect(hrefs.Docs).toBe(BASE_URL);
  expect(hrefs.Blog).toBe(`${BASE_URL}blog/`);
});

it("names every address of the shared list on a host this site knows", () => {
  const known = new Set([
    HOST_ORIGIN,
    SITE_ORIGIN,
    new URL(STORYBOOK_URL).origin,
    new URL(REPOSITORY_URL).origin,
  ]);
  for (const { href } of [...chrome.header, ...chrome.footer]) {
    expect(known.has(new URL(href).origin)).toBe(true);
  }
  expect(chrome.header.map(({ href }) => href)).toContain(STORYBOOK_URL);
  expect(chrome.header.map(({ href }) => href)).toContain(REPOSITORY_URL);
});

it("links the documentation to this site's own base path", () => {
  expect(HEADER_LINKS.find(({ current }) => current)?.href).toBe(BASE_URL);
});

it("links the blog to this site's /blog/ page", () => {
  expect(HEADER_LINKS.find(({ text }) => text === "Blog")?.href).toBe(
    `${BASE_URL}blog/`,
  );
});

it("marks Blog as the current page on its list and as the current section on a post, and Docs not at all inside the blog", () => {
  const blog = HEADER_LINKS.find(({ text }) => text === "Blog");
  const docs = HEADER_LINKS.find(({ text }) => text === "Docs");
  expect(blog).toBeDefined();
  expect(docs).toBeDefined();
  if (!blog || !docs) {
    return;
  }
  expect(ariaCurrentFor(blog, `${BASE_URL}blog/`)).toBe("page");
  expect(ariaCurrentFor(blog, `${BASE_URL}blog/mapcairn-0-6-0/`)).toBe("true");
  expect(ariaCurrentFor(blog, `${BASE_URL}tasks/add-a-layer/`)).toBeUndefined();
  expect(ariaCurrentFor(docs, `${BASE_URL}blog/`)).toBeUndefined();
  expect(
    ariaCurrentFor(docs, `${BASE_URL}blog/mapcairn-0-6-0/`),
  ).toBeUndefined();
});

it("marks Docs as the current page only on its own front page, and as the current section elsewhere", () => {
  const docs = HEADER_LINKS.find(({ current }) => current);
  expect(docs).toBeDefined();
  if (!docs) {
    return;
  }
  expect(ariaCurrentFor(docs, BASE_URL)).toBe("page");
  expect(ariaCurrentFor(docs, `${BASE_URL}tasks/add-a-layer/`)).toBe("true");
});

it("marks no other link as current", () => {
  for (const link of HEADER_LINKS.filter(({ current }) => !current)) {
    expect(ariaCurrentFor(link, BASE_URL)).toBeUndefined();
  }
});

it("sends the brand to the reference site's front page, not to this site's own", () => {
  expect(HOME_HREF).toBe(`${HOST_ORIGIN}/`);
  expect(HOME_HREF).toBe(chrome.home);
});
