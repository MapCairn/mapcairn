// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { axeViolations } from "./support/a11y";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The Commands button and its shortcut on the reference site: the button opens
 * the palette and gives focus back to itself, Command + K or Ctrl + K opens it
 * from inside the map but never from a field elsewhere on the page, Help and
 * the dialog's footer name the keys, the site's own commands are there, and
 * the bar keeps every label at the sizes where it wraps.
 */

/** The two platforms the shortcut tells apart, with the modifier each presses. */
const PLATFORMS = [
  { platform: "MacIntel", modifier: "Meta", keys: "Command + K" },
  { platform: "Win32", modifier: "Control", keys: "Ctrl + K" },
] as const;

/**
 * The viewports where the bar has the least room, with the largest text size
 * at which it stays on screen, as a percentage of the page's root size. A
 * short landscape screen has no room for the search pill, the bar and the
 * bottom row at 200 percent, so the bar gives way to the row there (DESIGN.md,
 * "Layout and slots"), as `collision.spec.ts` checks at 150 percent.
 */
const NARROW_VIEWPORTS = [
  { width: 320, height: 568, textPercent: 200 },
  { width: 844, height: 390, textPercent: 150 },
] as const;

/** Makes the page say it runs on `platform`, before any script of the page runs. */
async function pretendPlatform(page: Page, platform: string): Promise<void> {
  await page.addInitScript((name) => {
    Object.defineProperty(Navigator.prototype, "platform", {
      get: () => name,
    });
    // The page reads the user-agent data first, where a browser has it.
    Object.defineProperty(Navigator.prototype, "userAgentData", {
      get: () => undefined,
    });
  }, platform);
}

/** Opens the map with the platform named, and waits for the layout to rest. */
async function openOn(
  page: Page,
  mapPage: MapPage,
  platform: string,
): Promise<void> {
  await pretendPlatform(page, platform);
  await mapPage.goto();
  await collapseCredits(mapPage);
}

/**
 * Closes the open palette with Escape and waits until it has finished closing.
 * The dialog is hidden at once, but the palette gives focus back and forgets it
 * was open in the dialog's `close` event, a task later, so a key or a focus
 * change in between would be undone by it. A task queued now runs after that one.
 */
async function closeWithEscape(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("palette")).toBeHidden();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

test.describe("the Commands button", () => {
  test.use({ fastCredits: true });

  test("opens the palette, and Escape gives focus back to the button", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.commandsButton.click();
    await expect(page.getByTestId("palette")).toBeVisible();
    await expect(page.getByTestId("palette-input")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(mapPage.commandsButton).toBeFocused();
  });

  test("offers the site's own commands, and a command that leaves the page goes to it", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.commandsButton.click();
    const options = page.getByTestId("palette-option");
    await expect(
      options.filter({ hasText: mapPage.messages["settings.privacy.link"] }),
    ).toHaveCount(1);
    await expect(
      options.filter({ hasText: mapPage.messages["host.about.product"] }),
    ).toHaveCount(1);
    await expect(
      options.filter({ hasText: mapPage.messages["host.about.link"] }),
    ).toHaveCount(1);
    await options
      .filter({ hasText: mapPage.messages["settings.privacy.link"] })
      .click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test("the source command opens the repository in a new tab", async ({
    page,
    mapPage,
  }) => {
    await page
      .context()
      .route(/github\.com/, (route) =>
        route.fulfill({ status: 200, body: "" }),
      );
    await mapPage.goto();
    await mapPage.commandsButton.click();
    const opened = page.waitForEvent("popup");
    await page
      .getByTestId("palette-option")
      .filter({ hasText: mapPage.messages["host.about.link"] })
      .click();
    const popup = await opened;
    expect(popup.url()).toContain("github.com");
    expect(await popup.evaluate(() => window.opener)).toBeNull();
  });
});

test.describe("the shortcut", () => {
  test.use({ fastCredits: true });

  for (const { platform, modifier, keys } of PLATFORMS) {
    test.describe(`on ${platform}`, () => {
      test(`${modifier}+K opens the palette from the map, the search field and the Layers panel`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        const palette = page.getByTestId("palette");

        await mapPage.focusMap();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
        await closeWithEscape(page);
        await expect(mapPage.region).toBeFocused();

        await mapPage.searchInput.focus();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
        await closeWithEscape(page);
        await expect(mapPage.searchInput).toBeFocused();

        await mapPage.mapOptionsButton.click();
        await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
        await mapPage.sheetHeading.focus();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
      });

      test(`the other platform's modifier does nothing, and the button and the dialog name ${keys}`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        const other = modifier === "Meta" ? "Control" : "Meta";
        await mapPage.focusMap();
        await page.keyboard.press(`${other}+K`);
        await expect(page.getByTestId("palette")).toBeHidden();
        await expect(mapPage.commandsButton).toHaveAttribute(
          "aria-keyshortcuts",
          `${modifier}+K`,
        );
        await mapPage.commandsButton.click();
        await expect(page.getByTestId("palette-footer")).toContainText(keys);
      });

      test(`Help lists ${keys}`, async ({ page, mapPage, isMobile }) => {
        // Help leaves its Keyboard topic out for a touch screen.
        test.skip(isMobile, "the Keyboard topic is for a fine pointer");
        await openOn(page, mapPage, platform);
        await mapPage.openSettings();
        const keyboard = page.getByTestId("help-keyboard");
        await expect(
          keyboard.getByText(mapPage.messages["keyHelp.map.palette"]),
        ).toBeVisible();
        await expect(keyboard.getByText(keys, { exact: true })).toBeVisible();
      });
    });
  }

  test("does nothing in a field outside the map", async ({ page, mapPage }) => {
    await openOn(page, mapPage, "Win32");
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.id = "outside-field";
      field.setAttribute("aria-label", "Outside field");
      document.body.append(field);
    });
    await page.locator("#outside-field").focus();
    await page.keyboard.press("Control+K");
    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(page.locator("#outside-field")).toBeFocused();
  });
});

test.describe("the bar keeps every label", () => {
  test.use({ fastCredits: true, reducedMotion: "reduce" });

  for (const language of [null, "af"] as const) {
    test.describe(language ?? "English", () => {
      test.use({ language });

      for (const viewport of NARROW_VIEWPORTS) {
        test(`at ${viewport.textPercent} percent text and ${viewport.width}x${viewport.height}`, async ({
          page,
          mapPage,
        }) => {
          await page.setViewportSize(viewport);
          await mapPage.goto();
          await page.evaluate((percent) => {
            document.documentElement.style.fontSize = `${percent}%`;
          }, viewport.textPercent);
          await waitForStableLayout(page);
          await collapseCredits(mapPage);
          await expect(page.locator('[data-chrome="bar"]')).toHaveAttribute(
            "data-crowded",
            "false",
          );

          const m = mapPage.messages;
          const labels = [
            m["chrome.bar.layers"],
            m["chrome.bar.draw"],
            m["chrome.bar.settings"],
            m["chrome.bar.commands"],
          ];
          for (const label of labels) {
            const button = mapPage.toolBar.getByRole("button", {
              name: label,
              exact: true,
            });
            // The capped bar scrolls at large text: every button must be reachable.
            await button.scrollIntoViewIfNeeded();
            await expect(button).toBeInViewport({ ratio: 1 });
            const clipped = await button.evaluate(
              (element) => element.scrollWidth > element.clientWidth,
            );
            expect(clipped, `${label} is not cut off`).toBe(false);
            expect(await button.textContent()).toContain(label);
          }
        });
      }
    });
  }
});

test.describe("axe @a11y", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the open palette passes in ${colorScheme} @a11y`, async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ colorScheme });
      await mapPage.goto();
      await mapPage.commandsButton.click();
      await expect(page.getByTestId("palette")).toBeVisible();
      await expect(page.getByTestId("palette-footer")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
