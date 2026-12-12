// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Page, test } from "@playwright/test";
import { open, prepare, THEMES } from "./support";

/** A page of the documentation and the two pages of the blog, which must share one frame. */
const DOC = "/tasks/choose-a-basemap/";
const LIST = "/blog/";
const POST = "/blog/mapcairn-0-6-0/";

/** The side column's `nav` on each kind of page: the docs tree or the recent posts. */
const SIDE =
  'nav[aria-label="Docs sidebar"], nav[aria-label*="Blog recent posts"]';

interface Frame {
  readonly side: number;
  readonly main: number;
  readonly toc: number | null;
  readonly h1Size: string;
  readonly h1Colour: string;
  readonly h1Weight: string;
  readonly bodySize: string;
  readonly linkColour: string | null;
  readonly linkDecoration: string | null;
}

/** Where the columns start and how the heading and a link in the text are set, on the page now open. */
function frameOf(page: Page): Promise<Frame> {
  return page.evaluate((sideSelector) => {
    const left = (selector: string): number | null => {
      const element = document.querySelector(selector);
      return element ? Math.round(element.getBoundingClientRect().left) : null;
    };
    const style = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) {
        throw new Error(`${selector} is not on the page`);
      }
      return getComputedStyle(element);
    };
    const h1 = style("main h1");
    const linkElement = document.querySelector("main .markdown p a");
    const link = linkElement ? getComputedStyle(linkElement) : null;
    return {
      side: left(sideSelector) ?? -1,
      main: left("main h1") ?? -1,
      toc: left(".table-of-contents"),
      h1Size: h1.fontSize,
      h1Colour: h1.color,
      h1Weight: h1.fontWeight,
      bodySize: style("main .markdown p").fontSize,
      linkColour: link?.color ?? null,
      linkDecoration: link?.textDecorationLine ?? null,
    };
  }, SIDE);
}

for (const theme of THEMES) {
  test(`a blog post and the blog list share the documentation's frame, headings and links (${theme})`, async ({
    page,
  }) => {
    await prepare(page, theme, 1440);
    await open(page, DOC);
    // With nothing stored, the site follows the system's colour scheme, as the product page does.
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const doc = await frameOf(page);
    await open(page, POST);
    const post = await frameOf(page);
    expect(post.side).toBe(doc.side);
    expect(post.main).toBe(doc.main);
    expect(post.toc).toBe(doc.toc);
    expect(post.h1Size).toBe(doc.h1Size);
    expect(post.h1Colour).toBe(doc.h1Colour);
    expect(post.h1Weight).toBe(doc.h1Weight);
    expect(post.bodySize).toBe(doc.bodySize);
    expect(post.linkColour).toBe(doc.linkColour);
    expect(post.linkDecoration).toBe(doc.linkDecoration);
    await open(page, LIST);
    const list = await frameOf(page);
    expect(list.side).toBe(doc.side);
    expect(list.main).toBe(doc.main);
    expect(list.h1Size).toBe(doc.h1Size);
    expect(list.h1Colour).toBe(doc.h1Colour);
  });
}

test("a blog list title is a heading of the documentation's title step, in the text colour", async ({
  page,
}) => {
  await prepare(page, "light", 1440);
  await open(page, DOC);
  const docH2 = await page
    .locator("main .markdown h2")
    .first()
    .evaluate((h) => {
      const s = getComputedStyle(h);
      return { size: s.fontSize, colour: s.color };
    });
  await open(page, LIST);
  const title = page.locator("main article header h2 a").first();
  const style = await title.evaluate((a) => {
    const s = getComputedStyle(a);
    return {
      size: s.fontSize,
      colour: s.color,
      decoration: s.textDecorationLine,
    };
  });
  expect(style.size).toBe(docH2.size);
  expect(style.colour).toBe(docH2.colour);
  expect(style.decoration).toBe("none");
});

test("a blog post names its section, links its Markdown copy and has a table of contents, as a documentation page does", async ({
  page,
}) => {
  await prepare(page, "light", 1440);
  await open(page, POST);
  await expect(
    page.getByRole("navigation", { name: "Breadcrumbs" }),
  ).toContainText("Blog");
  await expect(
    page.getByRole("link", { name: "View as Markdown" }),
  ).toHaveAttribute("href", "/blog/mapcairn-0-6-0.md");
  await expect(page.locator(".table-of-contents")).toBeVisible();
  await expect(
    page.locator(".blog-breadcrumbs [aria-current='page']"),
  ).toHaveText("MapCairn 0.6.0 is out");
});

test("the author is a plain line of text, not a bold link", async ({
  page,
}) => {
  await prepare(page, "light", 1440);
  await open(page, POST);
  const author = page.locator(".avatar__name").first();
  await expect(author.locator("a")).toHaveCount(0);
  expect(await author.evaluate((e) => getComputedStyle(e).fontWeight)).toBe(
    "400",
  );
});

for (const path of [DOC, LIST, POST]) {
  test(`the drawer on ${path} holds the same site links and its own list of pages`, async ({
    page,
  }) => {
    await prepare(page, "light", 390);
    await open(page, path);
    await page.getByRole("button", { name: /Toggle navigation bar/i }).click();
    const drawer = page.locator(".navbar-sidebar");
    await expect(
      drawer.getByRole("navigation", { name: "Site links" }).getByRole("link"),
    ).toHaveText(["Playground", "Docs", "Blog", "Storybook", "GitHub"]);
    for (const link of await drawer
      .getByRole("navigation", { name: "Site links" })
      .getByRole("link")
      .all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
  });
}
