// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { expect, test } from "./fixtures";
import { MapPage } from "./pages/MapPage";
import { settleFrames } from "./support/timers";

/*
 * The Language select is native. Where an arrow key on a closed select changes
 * its value and fires `change` for each press (Linux Chromium, Firefox), every
 * press asks for a language; elsewhere the key opens the list. Either way the
 * page must end in the language the select shows, and one polite message must
 * say so only when the language changed.
 */
test.use({ reducedMotion: "reduce" });

const AFRIKAANS_CHUNK = "**/assets/js/afHost-*.js";

test("arrowing through the closed Language select leaves the page in the language the select shows", async ({
  page,
}, testInfo) => {
  const english = new MapPage(page, EN_GB_CATALOGUE);
  await english.goto();
  await english.openSettings();
  await page.getByRole("combobox", { name: "Language" }).focus();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  // The select's accessible name is in the page's language, which the key
  // presses may change before this line runs, so find it by test id from here.
  const language = page.getByTestId("language-select");
  const shown = await language.inputValue();
  testInfo.annotations.push({
    type: "closed select, two ArrowDown presses",
    description: `${testInfo.project.name}: value is "${shown}"`,
  });

  // The same assertions run whatever the browser did: the page follows the
  // select, and a message is spoken only when the language changed.
  await settleFrames(page);
  await expect(page.locator("html")).toHaveAttribute(
    "lang",
    shown === "auto" ? "en-GB" : shown,
  );
  await expect(language).toHaveValue(shown);
  await expect(page.getByTestId("live-region-polite")).toHaveText(
    shown === "af" ? "Taal: Afrikaans" : "",
  );
});

test("a language that finishes loading after another was chosen is dropped", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(AFRIKAANS_CHUNK, async (route) => {
    await held;
    await route.continue();
  });
  const english = new MapPage(page, EN_GB_CATALOGUE);
  await english.goto();
  await english.openSettings();
  const select = page.getByRole("combobox", { name: "Language" });

  await select.selectOption("af");
  await select.selectOption("en-GB");
  const loaded = page.waitForResponse(AFRIKAANS_CHUNK);
  release();
  await loaded;
  await settleFrames(page);

  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  await expect(select).toHaveValue("en-GB");
  await expect(english.settingsHeading).toBeVisible();
  await expect(page.getByTestId("language-status")).toHaveCount(0);
  await expect(page.getByTestId("live-region-polite")).toHaveText("");
});
