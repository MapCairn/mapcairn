// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import {
  offerSampleLanguages,
  SAMPLE_LANGUAGES,
  type SampleLanguage,
} from "./support/language";
import { collapseCredits, setTextSize } from "./support/states";

/*
 * What a person with a screen reader, a right-to-left language or a long
 * language name meets in the Language select. The test seam offers a sample
 * set: the shipped English and Afrikaans, the Arabic sample (right-to-left)
 * and a long Latin-script name.
 */
test.use({ reducedMotion: "reduce", fastCredits: true });

const LONG_NAME = "Português (Brasil)";

const BRAZILIAN: SampleLanguage = {
  tag: "pt-BR",
  label: LONG_NAME,
  direction: "ltr",
  messages: {},
};

const SAMPLES = [SAMPLE_LANGUAGES.ar as SampleLanguage, BRAZILIAN];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(offerSampleLanguages, SAMPLES);
});

test("each option names its language and direction, so it is read in that language", async ({
  mapPage,
  page,
}) => {
  await mapPage.goto();
  await mapPage.openSettings();
  const options = await page
    .getByTestId("language-select")
    .locator("option")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        value: (node as HTMLOptionElement).value,
        lang: node.getAttribute("lang"),
        dir: node.getAttribute("dir"),
      })),
    );

  expect(options).toEqual([
    { value: "auto", lang: null, dir: null },
    { value: "en-GB", lang: "en-GB", dir: "ltr" },
    { value: "af", lang: "af", dir: "ltr" },
    { value: "ar", lang: "ar", dir: "rtl" },
    { value: "pt-BR", lang: "pt-BR", dir: "ltr" },
  ]);
});

test("a right-to-left language mirrors the label, the text and the caret", async ({
  mapPage,
  page,
}) => {
  await mapPage.goto();
  await mapPage.openSettings();
  const select = page.getByTestId("language-select");
  await select.selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  const sides = await select.evaluate((node) => {
    const field = node.parentElement?.parentElement as HTMLElement;
    const label = field.querySelector("label") as HTMLElement;
    const caret = node.parentElement?.querySelector("svg") as SVGElement;
    const box = node.getBoundingClientRect();
    const caretBox = caret.getBoundingClientRect();
    return {
      selectDirection: getComputedStyle(node).direction,
      labelDirection: getComputedStyle(label).direction,
      caretNearLeft: caretBox.left - box.left < box.right - caretBox.right,
      caretInsideBox: caretBox.left >= box.left && caretBox.right <= box.right,
    };
  });

  expect(sides.selectDirection).toBe("rtl");
  expect(sides.labelDirection).toBe("rtl");
  expect(sides.caretNearLeft, "the caret sits at the end, on the left").toBe(
    true,
  );
  expect(sides.caretInsideBox).toBe(true);
  await expect(select).toHaveValue("ar");
});

test("a long name ends in an ellipsis in the closed select at 320 px and 200% text, and whole in the list", async ({
  mapPage,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mapPage.goto();
  await collapseCredits(mapPage);
  await mapPage.openSettings();
  await setTextSize(page, 200);
  const select = page.getByTestId("language-select");
  await select.selectOption("pt-BR");

  const drawn = await select.evaluate((node: HTMLSelectElement) => ({
    overflow: getComputedStyle(node).textOverflow,
    optionText: [...node.options].map((option) => option.text),
    value: node.selectedOptions[0]?.text,
  }));

  expect(drawn.overflow, "a name too long ends in an ellipsis").toBe(
    "ellipsis",
  );
  expect(drawn.value, "the value is the full name").toBe(LONG_NAME);
  expect(drawn.optionText, "the list carries the full name").toContain(
    LONG_NAME,
  );
});
