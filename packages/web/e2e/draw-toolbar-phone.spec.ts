// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * The draw toolbar's layout on a phone: it spans the screen's insets like the
 * bar and the sheet do, its status line is centered on the Shapes button and
 * starts where the controls below it start, and the three actions in its row
 * (Undo, Redo and Delete) carry the same border, so the icon-only two do not
 * read as disabled beside Undo.
 */
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "narrow phone", width: 320, height: 568 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 720 },
] as const;
const THEMES = ["light", "dark"] as const;
/** The screen inset: 12 px at the default text size. */
const SCREEN_INSET = 12;
/** The root font size the text-size setting reaches, in percent. */
const LARGE_TEXT_PERCENT = 200;
/** Sub-pixel rounding of a layout. */
const SLACK = 1;

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element has no box.");
  }
  return found;
}

/** What makes a button look like a boundary-drawn secondary one. */
function lookOf(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
      background: style.backgroundColor,
      radius: style.borderTopLeftRadius,
    };
  });
}

/** What a disabled and an enabled button's opacity is. */
const DISABLED_OPACITY = "0.5";
const ENABLED_OPACITY = "1";

for (const theme of THEMES) {
  for (const viewport of VIEWPORTS) {
    test.describe(`the draw toolbar on a ${viewport.name} in the ${theme} theme`, () => {
      test.beforeEach(async ({ page, mapPage }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme: theme });
        await mapPage.goto();
        await mapPage.startDrawing();
      });

      test("centers the status line on the Shapes button and starts it at the controls' edge", async ({
        mapPage,
      }) => {
        const status = await box(mapPage.drawStatus);
        const shapes = await box(mapPage.drawShapesButton);
        const modes = await box(mapPage.drawToolbar.getByRole("radiogroup"));

        expect(
          Math.abs(
            status.y + status.height / 2 - (shapes.y + shapes.height / 2),
          ),
        ).toBeLessThanOrEqual(SLACK);
        expect(Math.abs(status.x - modes.x)).toBeLessThanOrEqual(SLACK);
      });

      test("gives Undo, Redo, Delete and the point steppers the same border, fill and corners, faded only when disabled", async ({
        mapPage,
      }) => {
        await mapPage.drawAddPoint.click();
        await expect(mapPage.drawUndo).toBeEnabled();
        const undo = await lookOf(mapPage.drawUndo);

        expect(undo.border).not.toMatch(/^0px/);
        expect(await lookOf(mapPage.drawRedo)).toEqual(undo);
        expect(await lookOf(mapPage.drawRemove)).toEqual(undo);
        await expect(mapPage.drawUndo).toHaveCSS("opacity", ENABLED_OPACITY);
        await expect(mapPage.drawRedo).toHaveCSS("opacity", DISABLED_OPACITY);
      });

      test("starts the hint, caption and issue lines at the controls' left edge", async ({
        mapPage,
      }) => {
        const modes = await box(mapPage.drawToolbar.getByRole("radiogroup"));
        const lines = mapPage.drawToolbar.locator("p:visible");
        await expect(lines.first()).toBeVisible();

        for (const line of await lines.all()) {
          expect(Math.abs((await box(line)).x - modes.x)).toBeLessThanOrEqual(
            SLACK,
          );
        }
      });
    });
  }
}

for (const theme of THEMES) {
  for (const viewport of VIEWPORTS.filter(({ width }) => width < 768)) {
    test(`spans the screen insets on a ${viewport.name} in the ${theme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme });
      await mapPage.goto();
      await mapPage.startDrawing();

      const toolbar = await box(mapPage.drawToolbar);

      expect(Math.abs(toolbar.x - SCREEN_INSET)).toBeLessThanOrEqual(SLACK);
      expect(
        Math.abs(toolbar.x + toolbar.width - (viewport.width - SCREEN_INSET)),
      ).toBeLessThanOrEqual(SLACK);
    });
  }
}

test("keeps its own width beside the side panel at 200 percent text, where em is wide", async ({
  page,
  mapPage,
}) => {
  const tablet = VIEWPORTS[2];
  await page.setViewportSize(tablet);
  await mapPage.goto();
  await page.evaluate((percent) => {
    document.documentElement.style.fontSize = `${percent}%`;
  }, LARGE_TEXT_PERCENT);
  await mapPage.startDrawing();
  await expect(mapPage.chrome).toHaveAttribute("data-layout", "panel");

  const toolbar = await box(mapPage.drawToolbar);

  expect(toolbar.width).toBeLessThan(tablet.width - 2 * SCREEN_INSET - SLACK);
});
