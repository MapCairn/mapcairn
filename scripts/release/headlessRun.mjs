// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Runs the page built from `examples/headless` in the repository's Playwright
 * Chromium, under the policy line the README gives, with the default basemap's
 * real style answered from fixtures, presses an arrow key and Enter on its map
 * region, then prints what it saw. The consumer check runs this in a child
 * process (`consumerCheck.mjs`).
 *
 *   node scripts/release/headlessRun.mjs <built folder> <Chromium binary> <policy file>
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { isEntryPoint } from "../entryPoint.mjs";
import { workerProblems } from "./browserLeg.mjs";
import { headlessKeyProblems } from "./headlessLeg.mjs";
import { quickstartProblems } from "./quickstartLeg.mjs";
import { drawnFrame, openUnder } from "./quickstartRun.mjs";

/** The example's own map region and status line. */
const MAP_REGION = "#map";
const STATUS_LINE = "#status";

/** How long the status line may take to answer a key. */
const KEY_TIMEOUT = 10 * 1000;

/**
 * Presses a key on the focused map region and returns the status line once it
 * has changed, or as it is when it never does.
 *
 * @param {import("playwright-core").Page} page
 * @param {string} key
 * @returns {Promise<string>}
 */
async function statusAfter(page, key) {
  const status = page.locator(STATUS_LINE);
  const before = (await status.textContent()) ?? "";
  await page.locator(MAP_REGION).press(key);
  await page
    .waitForFunction(
      ({ selector, text }) =>
        document.querySelector(selector)?.textContent !== text,
      { selector: STATUS_LINE, text: before },
      { timeout: KEY_TIMEOUT },
    )
    .catch(() => undefined);
  return (await status.textContent()) ?? "";
}

/**
 * Draws the headless page and works its keyboard.
 *
 * @param {string} folder The built page.
 * @param {string} executablePath Chromium.
 * @param {string} policy The README's policy line.
 * @returns {Promise<string[]>} One line for each check that passed.
 * @throws When anything the leg looks for is missing, naming each problem.
 */
export async function runHeadless(folder, executablePath, policy) {
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  const browser = await chromium.launch({ executablePath });
  try {
    /** @type {string[]} */
    const problems = [];
    const run = await openUnder(browser, folder, policy, async (page) => {
      problems.push(...(await drawnFrame(page, { region: MAP_REGION })));
      await page.waitForLoadState("networkidle");
      const start = (await page.locator(STATUS_LINE).textContent()) ?? "";
      const afterArrow = await statusAfter(page, "ArrowRight");
      const afterEnter = await statusAfter(page, "Enter");
      problems.push(...headlessKeyProblems({ start, afterArrow, afterEnter }));
    });
    problems.push(
      ...quickstartProblems(run),
      ...workerProblems(run.workers, run.origin),
    );
    if (problems.length > 0) {
      throw new Error(problems.join("\n"));
    }
    return [
      "the page drew the default basemap, with no interface package: ok",
      "an arrow key moved the map and Enter named its center, in the status line: ok",
      "no policy violation, console error, uncaught error or request outside the page and the basemap's origin: ok",
    ];
  } finally {
    await browser.close();
  }
}

if (isEntryPoint(import.meta.url)) {
  try {
    const policy = (await readFile(process.argv[4] ?? "", "utf8")).trim();
    const lines = await runHeadless(
      process.argv[2] ?? "",
      process.argv[3] ?? "",
      policy,
    );
    process.stdout.write(JSON.stringify(lines));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  process.exit();
}
