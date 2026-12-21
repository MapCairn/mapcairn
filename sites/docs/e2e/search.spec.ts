// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { open } from "./support";

test("search opens with /, takes a query and opens a result with ArrowDown and Enter", async ({
  page,
}) => {
  await open(page, "/");
  const dialog = page.getByRole("dialog", { name: "Search the documentation" });
  const input = dialog.getByRole("searchbox", {
    name: "Search the documentation",
  });

  await page.keyboard.press("/");
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();

  await input.fill("basemap");
  const results = dialog.getByRole("link");
  await expect(results.first()).toBeVisible();

  await page.keyboard.press("ArrowDown");
  await expect(results.first()).toBeFocused();
  const target = await results.first().getAttribute("href");
  expect(target).toMatch(/^\//);

  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  const opened = new URL(page.url());
  expect(opened.pathname + opened.hash).toBe(target);
});

test("Escape closes the search dialog and focus returns to the Search button", async ({
  page,
}) => {
  await open(page, "/");
  const button = page.getByRole("button", { name: "Search" });
  await page.keyboard.press("/");
  const dialog = page.getByRole("dialog", { name: "Search the documentation" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test("search still finds an API symbol whose page search engines are asked to skip", async ({
  page,
}) => {
  await open(page, "/");
  await page.keyboard.press("/");
  const dialog = page.getByRole("dialog", { name: "Search the documentation" });
  await dialog
    .getByRole("searchbox", { name: "Search the documentation" })
    .fill("parseCoordinates");
  const result = dialog.getByRole("link").first();
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute(
    "href",
    /^\/api\/core\/parseCoordinates/,
  );

  await result.click();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, follow",
  );
});
