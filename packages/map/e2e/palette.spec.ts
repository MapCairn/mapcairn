// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import {
  axeViolations,
  findLongMotion,
  findMissingFocusRings,
  inspectControls,
} from "../../web/e2e/support/a11y";
import type { MapCairnMapElement } from "../src";
import { PalettePage } from "./pages/PalettePage";
import { viewportDetails } from "./pages/viewportDetails";

/** A small phone, a phone, a tablet and a desktop. */
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1280, height: 720 },
] as const;

/** A small phone upright and on its side, where a long list must scroll. */
const SHORT_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 568, height: 320 },
] as const;

/** The sizes the plan asks axe to scan the dialog at: a small phone, a tablet and a desktop. */
const A11Y_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
] as const;

/*
 * The command palette in a real browser, in the fixture's third page
 * (e2e/fixture/palette.html): a whole map over fake services with five
 * commands and a page button that opens the dialog. The unit tests run in a
 * DOM that has no top layer and no inert page, so the modal behaviour is
 * proved here.
 */
test.describe("command palette dialog", () => {
  test.use({ reducedMotion: "reduce" });

  test("opens as a modal over the page, with the field focused and every command listed", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    expect(
      await palette.dialog.evaluate((dialog) => dialog.matches(":modal")),
    ).toBe(true);
    await expect(palette.options.first()).toHaveAttribute(
      "aria-selected",
      "true",
    );
    for (const name of ["Tools", "Map style", "Page", "Page look"]) {
      await expect(
        palette.dialog.getByRole("group", { name, exact: true }),
      ).toBeVisible();
    }
    await expect(
      palette.options.filter({ hasText: "Page midnight" }),
    ).toHaveCount(1);
  });

  test("makes the page behind it inert, so Tab never reaches it", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    // Past its last control Tab leaves the page for the browser's own
    // interface, so focus is in the dialog or on nothing, never on the page.
    let reachedClose = false;
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press("Tab");
      reachedClose ||= await palette.close.evaluate(
        (button) => document.activeElement === button,
      );
      expect(
        await page.evaluate(() => {
          const focused = document.activeElement;
          return (
            focused === document.body || focused?.closest("dialog") != null
          );
        }),
      ).toBe(true);
    }
    expect(reachedClose).toBe(true);
    await expect(palette.opener).not.toBeFocused();
  });

  test("opens over a sheet at full height, and Escape closes only the palette", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const palette = new PalettePage(page);
    await palette.goto();
    await page.getByRole("button", { name: "Layers", exact: true }).click();
    const sheet = page.getByTestId("map-options-sheet");
    await page.getByRole("button", { name: "Resize panel" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet).toHaveAttribute("data-detent", "full");

    await page.evaluate(() =>
      (
        document.querySelector("mapcairn-map") as MapCairnMapElement | null
      )?.openPalette(),
    );
    await expect(palette.dialog).toBeVisible();
    await expect(palette.input).toBeFocused();
    await page.keyboard.type("page midnight");
    await expect(palette.options).toHaveCount(2);

    await page.keyboard.press("Escape");

    await expect(palette.dialog).toBeHidden();
    await expect(sheet).toHaveAttribute("data-detent", "full");
    await expect(sheet.locator(":focus")).toHaveCount(1);
  });

  test("filters as a person types and moves the active row with the arrows", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.press("ArrowDown");
    await expect(palette.options.nth(1)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(palette.input).toHaveAttribute(
      "aria-activedescendant",
      (await palette.options.nth(1).getAttribute("id")) ?? "",
    );
    await page.keyboard.type("page midnight");
    await expect(palette.options).toHaveCount(2);
    await expect(palette.options.first()).toContainText("Page midnight");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("zzzz");
    await expect(palette.options).toHaveCount(1);
    await expect(palette.options.first()).toContainText("Search for zzzz");
    await expect(palette.dialog.getByTestId("palette-empty")).toBeHidden();
  });

  test("runs the active command on Enter, after the dialog has closed and focus has returned", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.type("page settings");
    await page.keyboard.press("Enter");

    await expect(palette.dialog).toBeHidden();
    await expect(palette.map).toHaveAttribute("data-ran", "Page settings");
    await expect(palette.opener).toBeFocused();
  });

  test("keeps Shift+Tab inside the dialog too", async ({ page }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    let reachedClose = false;
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press("Shift+Tab");
      reachedClose ||= await palette.close.evaluate(
        (button) => document.activeElement === button,
      );
      expect(
        await page.evaluate(() => {
          const focused = document.activeElement;
          return (
            focused === document.body || focused?.closest("dialog") != null
          );
        }),
      ).toBe(true);
    }
    expect(reachedClose).toBe(true);
    await expect(palette.opener).not.toBeFocused();
  });

  test("a click on a row that cannot run says why and leaves the dialog open", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    // Playwright waits for an `aria-disabled` control to be enabled, so the
    // click is forced: a person can tap the row, and the dialog must answer.
    await palette.options.filter({ hasText: "Page locate" }).click({
      force: true,
    });

    await expect(palette.dialog).toBeVisible();
    await expect(palette.live).toHaveText("Location is not available here.");
    await expect(palette.map).not.toHaveAttribute("data-ran", /.+/);
  });

  test("runs the command that is clicked", async ({ page }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await palette.options.filter({ hasText: "Page daylight" }).click();

    await expect(palette.dialog).toBeHidden();
    await expect(palette.map).toHaveAttribute("data-ran", "Page daylight");
  });

  test("runs one of the SDK's own commands, which opens the panel it names", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.type("open settings");
    await expect(palette.options.first()).toContainText("Open Settings");
    await page.keyboard.press("Enter");

    await expect(palette.dialog).toBeHidden();
    await expect(
      page
        .getByRole("heading", { name: "Settings", level: 2 })
        .locator("visible=true"),
    ).toBeVisible();
  });

  test("sends nothing while a person types, then hands the text to the search box when the Search row is chosen", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));

    await page.keyboard.type("Cape Town", { delay: 20 });
    await expect(palette.options.last()).toContainText("Search for Cape Town");
    await expect(palette.live).not.toHaveText("");
    expect(requests).toEqual([]);

    await page.keyboard.press("Enter");

    await expect(palette.dialog).toBeHidden();
    await expect(page.getByTestId("location-search-input")).toHaveValue(
      "Cape Town",
    );
    await expect(page.getByTestId("location-search-input")).toBeFocused();
  });

  test("does not run a command that cannot run, and says why", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.type("page locate");
    await page.keyboard.press("Enter");

    await expect(palette.dialog).toBeVisible();
    await expect(palette.live).toHaveText("Location is not available here.");
    await expect(palette.map).not.toHaveAttribute("data-ran", /.+/);
  });

  test("Escape closes the dialog and returns focus to the control that opened it", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.press("Escape");

    await expect(palette.dialog).toBeHidden();
    await expect(palette.opener).toBeFocused();
  });

  test("the Close button closes it and returns focus too, with a target of 44 pixels", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    const box = await palette.close.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await palette.close.click();

    await expect(palette.dialog).toBeHidden();
    await expect(palette.opener).toBeFocused();
  });

  test("a tap on the backdrop closes it", async ({ page }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page
      .getByTestId("palette-backdrop")
      .click({ position: { x: 2, y: 2 } });

    await expect(palette.dialog).toBeHidden();
    await expect(palette.opener).toBeFocused();
  });

  test("says how many commands match, in its own live region", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    const total = await palette.options.count();
    await expect(palette.live).toHaveText(`${total} results`);
    await page.keyboard.type("page midnight");
    await expect(palette.live).toHaveText("1 result");
  });

  test("opens again after closing, with an empty field", async ({ page }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();
    const total = await palette.options.count();
    await page.keyboard.type("page midnight");
    await page.keyboard.press("Escape");
    await expect(palette.dialog).toBeHidden();

    await palette.open();

    await expect(palette.input).toHaveValue("");
    await expect(palette.options).toHaveCount(total);
  });

  for (const viewport of VIEWPORTS) {
    test(
      `fits the viewport and keeps its list in reach at ${viewport.width}x${viewport.height}`,
      viewportDetails(viewport),
      async ({ page }) => {
        await page.setViewportSize(viewport);
        const palette = new PalettePage(page);
        await palette.goto();
        await palette.open();

        const box = await palette.dialog.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(0);
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
          viewport.width,
        );
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
          viewport.height,
        );
        await expect(palette.close).toBeInViewport();
        await expect(palette.input).toBeInViewport();
      },
    );
  }

  for (const viewport of SHORT_VIEWPORTS) {
    for (const textSize of ["100%", "200%"]) {
      test(
        `scrolls a long list inside the panel at ${viewport.width}x${viewport.height} with text at ${textSize}`,
        viewportDetails(viewport),
        async ({ page }) => {
          await page.setViewportSize(viewport);
          const palette = new PalettePage(page);
          await palette.goto(60);
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = size;
          }, textSize);
          await palette.open();

          const panel = await palette.dialog
            .locator("[data-testid='palette-list']")
            .evaluate((list) => {
              const box = list.getBoundingClientRect();
              return {
                bottom: box.bottom,
                scrolls: list.scrollHeight > list.clientHeight,
                viewport: window.innerHeight,
              };
            });
          expect(panel.scrolls).toBe(true);
          expect(panel.bottom).toBeLessThanOrEqual(panel.viewport);
          // Up from the first row wraps to the last, which scrolls into view.
          await page.keyboard.press("ArrowUp");
          await expect(palette.options.last()).toBeInViewport();
          await expect(palette.close).toBeInViewport();
          await expect(palette.input).toBeInViewport();
        },
      );
    }
  }

  test("scrolls the Search row into view when typing makes it the active row", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.type("map");

    const active = palette.options.filter({ hasText: "Search for map" });
    await expect(active).toHaveAttribute("aria-selected", "true");
    await expect(active).toBeInViewport();
  });

  test("wraps a long unbroken query inside the list, with no horizontal scrollbar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    await page.keyboard.type("x".repeat(200));

    await expect(palette.options).toHaveCount(1);
    const list = palette.dialog.getByTestId("palette-list");
    expect(
      await list.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
  });

  for (const viewport of A11Y_VIEWPORTS) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(
        `passes axe and the control checks in the ${colorScheme} theme at ${viewport.width}x${viewport.height} @a11y`,
        viewportDetails(viewport),
        async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.emulateMedia({ colorScheme });
          const palette = new PalettePage(page);
          await palette.goto();
          await palette.open();
          await expect(page.locator("html")).toHaveCSS(
            "color-scheme",
            colorScheme,
          );

          expect(await axeViolations(page)).toEqual([]);
          const controls = await inspectControls(page);
          expect(controls.unnamed).toEqual([]);
          expect(controls.tooSmall).toEqual([]);
        },
      );
    }
  }

  test("every control in the dialog shows a focus ring @a11y", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    const result = await findMissingFocusRings(page, 12);

    expect(result.visited).toBeGreaterThan(0);
    expect(result.missing).toEqual([]);
  });

  test("reduced motion turns every transition and animation off while it is open @a11y", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await palette.goto();
    await palette.open();

    expect(await findLongMotion(page)).toEqual([]);
  });

  test("passes axe in forced colours and with more contrast @a11y", async ({
    page,
  }) => {
    const palette = new PalettePage(page);
    await page.emulateMedia({ forcedColors: "active", contrast: "more" });
    await palette.goto();
    await palette.open();

    expect(await axeViolations(page)).toEqual([]);
  });
});
