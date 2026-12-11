// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { scriptSearch } from "./support/services";
import { collapseCredits, setTextSize } from "./support/states";

/*
 * A small phone (320 by 568) at 200 percent text: the search pill shows its
 * whole placeholder, the bar's icons grow with their labels, and the Draw
 * toolbar's controls take the height of their words and no more than the 48 px
 * control size demands, so more of it is in view. At 100 percent the same
 * controls are the sizes they always were.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const SMALL_PHONE = { width: 320, height: 568 } as const;

/** The default size of the bar's icons, in px. */
const DEFAULT_ICON_PX = 24;

/** The size of a control that stays put as the text grows, in px. */
const FIXED_TARGET_PX = 48;

/** The size of a compact control (the shape switch, the pill's buttons) that stays put as the text grows, in px. */
const FIXED_COMPACT_TARGET_PX = 44;

/**
 * The most one text button takes at 200%: its line of body text (15 px at 200%
 * is 30 px, at a line height of 1.45) in 8 px of padding above and below and a
 * pixel of border, with a second line of words allowed, rounded up.
 */
const TALLEST_TEXT_BUTTON_PX = 72;

/** The one control of the Draw toolbar that is a switch of radios, by its test id. */
const SHAPE_SWITCH_OPTION = "draw-mode-line";

async function sizeOf(control: Locator) {
  const box = await control.boundingBox();
  if (box === null) {
    throw new Error("The control has no box.");
  }
  return box;
}

for (const language of [null, "en-XA"] as const) {
  test.describe(`${language ?? "English"} at 320x568`, () => {
    test.use({ language });

    test("the search placeholder is shown whole at 200% text, and the check can fail", async ({
      page,
      mapPage,
    }) => {
      test.skip(
        language !== null,
        "The expanded test language is 40 percent longer than English, more than this 200% text check at 320 wide is designed to hold.",
      );
      await page.setViewportSize(SMALL_PHONE);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await setTextSize(page, 200);
      const measure = (text?: string) =>
        page
          .getByTestId("location-search-input")
          .evaluate(async (input: HTMLInputElement, longer) => {
            await document.fonts.ready;
            const style = getComputedStyle(input);
            const context = document.createElement("canvas").getContext("2d");
            if (context === null) {
              throw new Error("No canvas context to measure the placeholder.");
            }
            context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            return {
              needed: context.measureText(longer ?? input.placeholder).width,
              available: input.clientWidth,
            };
          }, text);
      const room = await measure();
      expect(room.needed, "the placeholder fits the input").toBeLessThanOrEqual(
        room.available,
      );
      const tooLong = await measure(
        "A placeholder that is far longer than the pill",
      );
      expect(tooLong.needed, "a longer text would not").toBeGreaterThan(
        tooLong.available,
      );
    });

    test("the pill's buttons are 44 px at 200% text", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(SMALL_PHONE);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await setTextSize(page, 200);
      await page.getByTestId("location-search-input").fill("Cape Town");
      for (const id of ["location-search-submit", "location-search-clear"]) {
        const box = await sizeOf(page.getByTestId(id));
        expect(box.width, `${id} width`).toBeCloseTo(
          FIXED_COMPACT_TARGET_PX,
          0,
        );
        expect(box.height, `${id} height`).toBeCloseTo(
          FIXED_COMPACT_TARGET_PX,
          0,
        );
      }
    });

    for (const percent of [100, 200]) {
      test(`the Draw toolbar's controls at ${percent}% text`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize(SMALL_PHONE);
        await scriptSearch(page);
        await mapPage.goto();
        await collapseCredits(mapPage);
        await setTextSize(page, percent);
        await mapPage.startDrawing();
        const text = [
          mapPage.drawPrimary,
          page.getByTestId("draw-add-point"),
          page.getByTestId("draw-undo"),
        ];
        const icons = [
          page.getByTestId("draw-redo"),
          page.getByTestId("draw-remove"),
        ];
        for (const control of text) {
          const { height } = await sizeOf(control);
          expect(
            height,
            "at least the 48 px control size",
          ).toBeGreaterThanOrEqual(FIXED_TARGET_PX);
          if (percent === 100) {
            expect(height, "exactly that at the default size").toBeCloseTo(
              FIXED_TARGET_PX,
              0,
            );
          } else {
            expect(height, "no taller than its words need").toBeLessThanOrEqual(
              TALLEST_TEXT_BUTTON_PX,
            );
          }
        }
        for (const control of icons) {
          const box = await sizeOf(control);
          expect(box.width).toBeCloseTo(FIXED_TARGET_PX, 0);
          expect(box.height).toBeCloseTo(FIXED_TARGET_PX, 0);
        }
        const option = await sizeOf(page.getByTestId(SHAPE_SWITCH_OPTION));
        expect(
          option.height,
          "the shape switch is the 44 px compact size, and no taller than its words need",
        ).toBeGreaterThanOrEqual(FIXED_COMPACT_TARGET_PX);
        if (percent === 100) {
          expect(option.height).toBeCloseTo(FIXED_COMPACT_TARGET_PX, 0);
        } else {
          expect(option.height).toBeLessThanOrEqual(TALLEST_TEXT_BUTTON_PX);
        }
      });
    }
  });
}

test("the pill's buttons are the compact 44 px at 100% text", async ({
  page,
  mapPage,
}) => {
  await page.setViewportSize(SMALL_PHONE);
  await mapPage.goto();
  await collapseCredits(mapPage);
  await page.getByTestId("location-search-input").fill("Cape Town");
  for (const id of ["location-search-submit", "location-search-clear"]) {
    const box = await sizeOf(page.getByTestId(id));
    expect(box.width, `${id} width`).toBeCloseTo(FIXED_COMPACT_TARGET_PX, 0);
    expect(box.height, `${id} height`).toBeCloseTo(FIXED_COMPACT_TARGET_PX, 0);
  }
});

test("the bar's icons grow with the text", async ({ page, mapPage }) => {
  await page.setViewportSize(SMALL_PHONE);
  await mapPage.goto();
  await collapseCredits(mapPage);
  const icon = page.getByTestId("tool-bar").locator("button svg").first();
  const atDefault = await sizeOf(icon);
  expect(atDefault.width).toBeCloseTo(DEFAULT_ICON_PX, 0);
  await setTextSize(page, 200);
  const atLarge = await sizeOf(icon);
  expect(atLarge.width).toBeCloseTo(DEFAULT_ICON_PX * 2, 0);
  expect(atLarge.height).toBeCloseTo(DEFAULT_ICON_PX * 2, 0);
});
