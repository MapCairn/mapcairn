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
  const select = page.getByRole("combobox", { name: "Language" });
  await select.focus();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const shown = await select.inputValue();
  const changed = shown !== "auto";
  testInfo.annotations.push({
    type: "closed select, two ArrowDown presses",
    description: `${testInfo.project.name}: ${changed ? `value is "${shown}"` : "value unchanged"}`,
  });

  if (!changed) {
    await settleFrames(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    await expect(page.getByTestId("live-region-polite")).toHaveText("");
    return;
  }
  await expect(page.locator("html")).toHaveAttribute("lang", shown);
  await expect(page.getByRole("combobox", { name: "Taal" })).toHaveValue(shown);
  await expect(page.getByTestId("live-region-polite")).toHaveText(
    "Taal: Afrikaans",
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
