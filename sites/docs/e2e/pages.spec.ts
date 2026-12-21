// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { ARCHITECTURE_DIAGRAM_PATHS, open, prepare } from "./support";

test("the 404 page's document title is its heading, with links to the three starting points", async ({
  page,
}) => {
  await open(page, "/this-page-does-not-exist/");
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("This page doesn't exist");
  await expect(page).toHaveTitle(/^This page doesn't exist/);
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Get started" })).toBeVisible();
  await expect(main.getByRole("link", { name: "API reference" })).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Troubleshooting" }),
  ).toBeVisible();
  await expect(main).not.toContainText("press /");
});

test("Docs is the current page on its own front page and the current section elsewhere", async ({
  page,
}) => {
  await prepare(page, "light", 1280);
  const docs = page
    .getByRole("navigation", { name: "Site links" })
    .getByRole("link", { name: "Docs" });
  await open(page, "/");
  await expect(docs).toHaveAttribute("aria-current", "page");
  await open(page, "/tasks/choose-a-basemap/");
  await expect(docs).toHaveAttribute("aria-current", "true");
});

for (const width of [390, 1280]) {
  test(`no two navigation landmarks share a label at ${width} px`, async ({
    page,
  }) => {
    await prepare(page, "light", width);
    await open(page, "/tasks/choose-a-basemap/");
    if (width < 997) {
      await page.getByRole("button", { name: /navigation bar/i }).click();
    }
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll("nav")]
        .filter((nav) => nav.checkVisibility({ visibilityProperty: true }))
        .map((nav) => nav.getAttribute("aria-label") ?? "(no label)"),
    );
    expect(labels.length).toBeGreaterThan(1);
    expect(new Set(labels).size).toBe(labels.length);
  });
}

for (const width of [320, 390]) {
  for (const path of ["/architecture/", ...ARCHITECTURE_DIAGRAM_PATHS]) {
    test(`the diagrams on ${path} fit the column at ${width} px, with a text alternative`, async ({
      page,
    }) => {
      await prepare(page, "light", width);
      await open(page, path);
      const figures = page.locator(".flowchart");
      expect(await figures.count()).toBeGreaterThan(0);
      const overflowing = await page.evaluate(() => [
        document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
        ...[...document.querySelectorAll<HTMLElement>(".flowchart")].map(
          (figure) => figure.scrollWidth > figure.clientWidth,
        ),
      ]);
      expect(overflowing.every((over) => !over)).toBe(true);
      for (const svg of await page.locator(".flowchart svg").all()) {
        await expect(svg).toHaveAccessibleName(
          /^Diagram of \d+ boxes and \d+ arrows.* points to /,
        );
      }
    });
  }
}

for (const width of [320, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the visual design page fits the column at ${width} px and draws both themes, whichever one is chosen (${theme})`, async ({
      page,
    }) => {
      await prepare(page, theme, width);
      await open(page, "/design/visual-tokens/");
      const drawn = await page.evaluate(() => ({
        overflows:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
        backgrounds: [
          ...document.querySelectorAll<HTMLElement>(".dt-theme"),
        ].map((block): [string, string] => [
          block.dataset.theme ?? "",
          getComputedStyle(block).backgroundColor,
        ]),
      }));
      expect(drawn.overflows).toBe(false);
      const colourOf = (name: string): Set<string> =>
        new Set(
          drawn.backgrounds
            .filter(([blockTheme]) => blockTheme === name)
            .map(([, colour]) => colour),
        );
      expect(colourOf("light").size).toBe(1);
      expect(colourOf("dark").size).toBe(1);
      expect([...colourOf("light")][0]).not.toBe([...colourOf("dark")][0]);
    });
  }
}

test("each roadmap card's link names its milestone", async ({ page }) => {
  await open(page, "/roadmap/");
  const links = page.getByRole("link", { name: /^View .+ on GitHub$/ });
  expect(await links.count()).toBeGreaterThan(0);
  await expect(
    page.getByRole("link", { name: "View on GitHub", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Work under way. These run in parallel."),
  ).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`a docs page links its Markdown copy and the index of copies from the footer at ${width} px`, async ({
    page,
    request,
  }) => {
    await prepare(page, "light", width);
    await open(page, "/tasks/choose-a-basemap/");
    const article = page.getByRole("article");
    const copy = article.getByRole("link", { name: "View as Markdown" });
    await expect(copy).toBeVisible();
    await expect(copy).toHaveAttribute("href", "/tasks/choose-a-basemap.md");
    const box = await copy.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await copy.focus();
    await expect(copy).toBeFocused();
    const answer = await request.get("/tasks/choose-a-basemap.md");
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]).toContain("text/markdown");

    const index = page
      .getByRole("contentinfo")
      .getByRole("link", { name: "LLMs" });
    await expect(index).toHaveAttribute("href", "/llms.txt");
    expect((await request.get("/llms.txt")).status()).toBe(200);
  });
}

test("a blog post links its Markdown copy, which starts with the post's title", async ({
  page,
  request,
}) => {
  await open(page, "/blog/what-mapcairn-is/");
  const link = page.getByRole("link", { name: "View as Markdown" });
  await expect(link).toHaveAttribute("href", "/blog/what-mapcairn-is.md");
  const copy = await request.get("/blog/what-mapcairn-is.md");
  expect(copy.status()).toBe(200);
  expect(await copy.text()).toMatch(
    /^# What MapCairn is, and what it is not\n/,
  );
  expect(await copy.text()).not.toContain("<!-- truncate -->");
});

test("the header marks the current section visibly, not only for a screen reader", async ({
  page,
}) => {
  await prepare(page, "light", 1280);
  const links = page.getByRole("navigation", { name: "Site links" });
  const underline = (name: string) =>
    links
      .getByRole("link", { name })
      .evaluate((link) => getComputedStyle(link).textDecorationLine);
  await open(page, "/tasks/choose-a-basemap/");
  expect(await underline("Docs")).toBe("underline");
  expect(await underline("Blog")).toBe("none");
  await open(page, "/blog/");
  expect(await underline("Blog")).toBe("underline");
  expect(await underline("Docs")).toBe("none");
});

test("every page of the site reaches the product page, the playground, the docs and the blog in one click", async ({
  page,
}) => {
  await prepare(page, "light", 1280);
  for (const path of ["/", "/tasks/choose-a-basemap/", "/blog/"]) {
    await open(page, path);
    await expect(page.locator(".navbar .navbar__brand")).toHaveAttribute(
      "href",
      "https://mapcairn.org/",
    );
    const links = page
      .locator(".navbar")
      .getByRole("navigation", { name: "Site links" });
    for (const name of ["Playground", "Docs", "Blog"]) {
      await expect(links.getByRole("link", { name })).toBeVisible();
    }
    const footer = page.getByRole("contentinfo");
    for (const name of ["Blog", "Try the playground", "Source code"]) {
      await expect(footer.getByRole("link", { name })).toBeVisible();
    }
  }
});

test("the sitemap lists the API overview and package pages but no single-symbol page", async ({
  request,
}) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/api/core/</loc>");
  expect(xml).toContain("/api/core/contracts/</loc>");
  expect(xml).not.toContain("/api/core/parseCoordinates/");
});

test("an API package page stays open to search engines", async ({ page }) => {
  await open(page, "/api/core/");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
