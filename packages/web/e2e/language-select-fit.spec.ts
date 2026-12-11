// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { MapPage } from "./pages/MapPage";
import {
  catalogueText,
  offerSampleLanguages,
  SAMPLE_LANGUAGES,
  type SampleLanguage,
} from "./support/language";
import {
  collapseCredits,
  setTextSize,
  viewportDetails,
} from "./support/states";

/*
 * A native select cannot wrap the value it shows, so the Automatic choice (the
 * language it resolves to, then a short word) has to fit the select's own width
 * at 200 percent text, on a phone and on a desktop, in both themes. A name too long for the room still ends in an ellipsis rather than
 * being cut, and the select's value is the option's full text.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

// The site offers English only, so the select shows when the test seam offers a sample language.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(offerSampleLanguages, [
    SAMPLE_LANGUAGES["en-XA"] as SampleLanguage,
  ]);
});

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
] as const;

const LANGUAGES = [
  { name: "English", locale: "en-GB", shown: "English" },
] as const;

for (const language of LANGUAGES) {
  test.describe(`${language.name} Automatic`, () => {
    test.use({ locale: language.locale });

    for (const viewport of VIEWPORTS) {
      for (const colorScheme of ["light", "dark"] as const) {
        test(
          `fits the select at 200% text, ${viewport.width}x${viewport.height}, ${colorScheme}`,
          viewportDetails(viewport),
          async ({ page }) => {
            const mapPage = new MapPage(page, catalogueText(language.locale));
            await page.setViewportSize(viewport);
            await page.emulateMedia({ colorScheme });
            await mapPage.goto();
            await collapseCredits(mapPage);
            await mapPage.openSettings();
            await setTextSize(page, 200);
            const select = page.getByTestId("language-select");
            await expect(select).toHaveValue("auto");

            const measure = (text?: string) =>
              select.evaluate(async (element: HTMLSelectElement, longer) => {
                await document.fonts.ready;
                const style = getComputedStyle(element);
                const context = document
                  .createElement("canvas")
                  .getContext("2d");
                if (context === null) {
                  throw new Error("No canvas context to measure the value.");
                }
                context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                const shown = element.selectedOptions[0]?.text ?? "";
                const padding =
                  Number.parseFloat(style.paddingInlineStart) +
                  Number.parseFloat(style.paddingInlineEnd);
                return {
                  shown,
                  needed: context.measureText(longer ?? shown).width,
                  available: element.clientWidth - padding,
                  overflow: style.textOverflow,
                };
              }, text);

            const room = await measure();
            expect(room.shown).toContain(language.shown);
            expect(
              room.needed,
              "the value fits the select",
            ).toBeLessThanOrEqual(room.available);
            expect(room.overflow, "a longer name ends in an ellipsis").toBe(
              "ellipsis",
            );
            const tooLong = await measure(
              `${room.shown} and a far longer name`,
            );
            expect(tooLong.needed, "the check can fail").toBeGreaterThan(
              tooLong.available,
            );
          },
        );
      }
    }
  });
}
