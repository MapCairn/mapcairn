// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  offerSampleLanguages,
  SAMPLE_LANGUAGES,
  type SampleLanguage,
} from "./support/language";

test.use({ reducedMotion: "reduce", fastCredits: true });

// The site offers English only, so the select shows when the test seam offers a sample language.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(offerSampleLanguages, [
    SAMPLE_LANGUAGES["en-XA"] as SampleLanguage,
  ]);
});

/** What the Language select and its caret are drawn with, read from the page. */
async function drawn(select: Locator) {
  return select.evaluate((node) => {
    const field = node.parentElement as HTMLElement;
    const caret = field.querySelector("svg") as SVGElement;
    const own = getComputedStyle(node);
    const mark = getComputedStyle(caret);
    const box = node.getBoundingClientRect();
    const caretBox = caret.getBoundingClientRect();
    return {
      appearance: own.appearance,
      padEnd: Number.parseFloat(own.paddingInlineEnd),
      color: own.color,
      caretColor: mark.color,
      caretEvents: mark.pointerEvents,
      caretOpacity: mark.opacity,
      caretWidth: caretBox.width,
      caretInsideEnd: box.right - caretBox.right,
      caretInsideBox: caretBox.left >= box.left && caretBox.right <= box.right,
    };
  });
}

test.describe("the Language select, drawn as a native select with its own caret", () => {
  test("takes the browser's arrow off, keeps the text clear of the caret and lets a press reach the select", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();
    const select = mapPage.page.getByTestId("language-select");
    const state = await drawn(select);

    expect(state.appearance).toBe("none");
    expect(state.caretEvents).toBe("none");
    expect(state.caretInsideBox).toBe(true);
    // The text stops before the caret and the gap on its far side.
    expect(state.padEnd).toBeGreaterThanOrEqual(
      state.caretWidth + state.caretInsideEnd,
    );
  });

  test("dims the caret with a disabled select", async ({ mapPage }) => {
    await mapPage.goto();
    await mapPage.openSettings();
    const select = mapPage.page.getByTestId("language-select");
    await select.evaluate((node) => {
      (node as HTMLSelectElement).disabled = true;
    });

    expect((await drawn(select)).caretOpacity).toBe("0.5");
  });

  test("draws the caret in the text colour under forced colours", async ({
    mapPage,
  }) => {
    await mapPage.page.emulateMedia({ forcedColors: "active" });
    await mapPage.goto();
    await mapPage.openSettings();
    const state = await drawn(mapPage.page.getByTestId("language-select"));

    expect(state.caretColor).toBe(state.color);
  });
});
