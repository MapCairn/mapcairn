// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * The draw toolbar's layout on a phone: it spans the screen's insets like the
 * bar and the sheet do, its status line is centred on the Shapes button and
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
/** Sub-pixel rounding of a layout. */
const SLACK = 1;

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element has no box.");
  }
  return found;
}

/** The border of a button as drawn. */
function borderOf(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`;
  });
}

for (const theme of THEMES) {
  for (const viewport of VIEWPORTS) {
    test.describe(`the draw toolbar on a ${viewport.name} in the ${theme} theme`, () => {
      test.beforeEach(async ({ page, mapPage }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme: theme });
        await mapPage.goto();
        await mapPage.startDrawing();
      });

      test("centres the status line on the Shapes button and starts it at the controls' edge", async ({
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

      test("gives Undo, Redo and Delete the same border", async ({
        mapPage,
      }) => {
        const undo = await borderOf(mapPage.drawUndo);

        expect(undo).not.toMatch(/^0px/);
        expect(await borderOf(mapPage.drawRedo)).toBe(undo);
        expect(await borderOf(mapPage.drawRemove)).toBe(undo);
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
