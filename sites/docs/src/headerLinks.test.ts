// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ariaCurrentFor, HEADER_LINKS } from "./headerLinks";
import { BASE_URL } from "./siteConfig";

it("has the product page's header links, in its order", () => {
  const host = readFileSync(
    new URL(
      "../../../packages/web/src/product/productContent.ts",
      import.meta.url,
    ),
    "utf8",
  );
  const block = /export const HEADER_LINKS[^=]*=\s*\[([\s\S]*?)\];/.exec(host);
  const labels = [...(block?.[1] ?? "").matchAll(/text:\s*"([^"]+)"/g)].map(
    (match) => match[1],
  );
  expect(labels).toEqual(HEADER_LINKS.map(({ text }) => text));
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
