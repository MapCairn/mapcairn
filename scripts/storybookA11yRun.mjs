// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Fails when a story of the built Storybook has an accessibility violation,
 * which the accessibility panel shows only to a person who opens it
 * (`parameters.a11y.test` is `"error"` in the preview, and nothing reads it in
 * CI otherwise).
 *
 *   node scripts/storybookA11yRun.mjs [built Storybook folder]
 *
 * It serves the folder from 127.0.0.1 on a port the system picks, opens each
 * story's frame in one Chromium for each variant (`VARIANTS`: the themes and
 * the 200 percent text size), waits for the preview to finish rendering and runs
 * axe over the story's root with the rules the panel runs (axe's defaults, as
 * the preview sets no tags), then prints one line for each violating node and
 * exits 1. A story whose own setting is `"todo"` or `"off"` is left out, so an
 * exemption sits where the story is written, with its reason. A page
 * error or a story that does not finish rendering fails the run too.
 * `@axe-core/playwright` is a dependency of `packages/map`, where the stories
 * live, so it is read from there.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "./entryPoint.mjs";
import { closeServer, serve } from "./release/browserRun.mjs";
import { chromiumExecutable } from "./release/consumerLegs.mjs";
import {
  isExempt,
  storyIds,
  VARIANTS,
  variantUrl,
  violationLines,
} from "./storybookA11y.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Where `pnpm run storybook:build` writes the static Storybook. */
const DEFAULT_FOLDER = path.join(REPO, "packages", "map", "storybook-static");

/** How many pages check at once: enough to hide page loads, few enough to leave the machine usable. */
const PAGES_AT_ONCE = 3;

/** How long a story may take to finish rendering, in ms. A docs page draws several maps; a story draws one. */
const RENDER_TIMEOUT = 30 * 1000;

/** The root of a story's canvas, which the panel analyses. */
const STORY_ROOT = "#storybook-root";

/** The render phases after which the story has drawn, or failed to. */
const SETTLED_PHASES = ["finished", "errored", "aborted"];

/**
 * The part of `@axe-core/playwright` the check uses, typed here because the
 * package resolves from `packages/map`, not from the scripts.
 *
 * @typedef {new (options: { page: import("playwright-core").Page }) => {
 *   include(selector: string): { analyze(): Promise<{ violations: Parameters<typeof violationLines>[2] }> }
 * }} AxeBuilderClass
 */

/**
 * Runs `task` over `items`, `limit` at a time, keeping the results in order.
 *
 * @template T, R
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} task
 * @returns {Promise<R[]>}
 */
async function inBatches(items, limit, task) {
  /** @type {R[]} */
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let index = next++; index < items.length; index = next++) {
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

/**
 * The lines for one story at one variant, on a page the caller owns.
 *
 * @param {import("playwright-core").Page} page
 * @param {AxeBuilderClass} AxeBuilder
 * @param {string} origin
 * @param {string} id
 * @param {(typeof VARIANTS)[number]} variant
 * @returns {Promise<string[]>}
 */
async function checkStory(page, AxeBuilder, origin, id, variant) {
  /** @type {string[]} */
  const pageErrors = [];
  const onError = (/** @type {Error} */ error) =>
    pageErrors.push(error.message);
  const onConsole = (
    /** @type {import("playwright-core").ConsoleMessage} */ message,
  ) => {
    if (message.type() === "error") {
      pageErrors.push(message.text());
    }
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  try {
    await page.goto(variantUrl(origin, id, variant));
    await page.waitForFunction(
      (phases) =>
        phases.includes(
          /** @type {any} */ (window).__STORYBOOK_PREVIEW__?.currentRender
            ?.phase,
        ),
      SETTLED_PHASES,
      { timeout: RENDER_TIMEOUT },
    );
    const render = await page.evaluate(() => {
      const current = /** @type {any} */ (window).__STORYBOOK_PREVIEW__
        .currentRender;
      return { phase: current.phase, parameters: current.story?.parameters };
    });
    if (isExempt(render.parameters)) {
      return [];
    }
    if (render.phase !== "finished" || pageErrors.length > 0) {
      return [
        `${id} [${variant.name}] did not render cleanly: ${render.phase} ${pageErrors.join("; ")}`.trim(),
      ];
    }
    const results = await new AxeBuilder({ page })
      .include(STORY_ROOT)
      .analyze();
    return violationLines(id, variant.name, results.violations);
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
  }
}

/**
 * Checks every story of a built Storybook at every variant.
 *
 * @param {string} folder The built Storybook.
 * @param {{ executablePath?: string }} [options] The Chromium to launch.
 * @returns {Promise<string[]>} One line for each violating node or story that did not render; empty when all pass.
 */
export async function checkStorybook(folder, options = {}) {
  const index = JSON.parse(
    await readFile(path.join(folder, "index.json"), "utf8"),
  );
  const ids = storyIds(index);
  const require = createRequire(
    path.join(REPO, "packages", "map", "package.json"),
  );
  const AxeBuilder =
    require("@axe-core/playwright").default ?? require("@axe-core/playwright");
  const { chromium } = createRequire(path.join(REPO, "package.json"))(
    "playwright-core",
  );
  // No Content-Security-Policy: the check reads what a person sees, and the
  // build step already checks the policy the hosted site sends.
  const server = await serve(path.resolve(folder), "");
  /** @type {import("playwright-core").Browser | undefined} */
  let browser;
  try {
    browser = await chromium.launch({ executablePath: options.executablePath });
    const { port } = /** @type {import("node:net").AddressInfo} */ (
      server.address()
    );
    const origin = `http://127.0.0.1:${port}`;
    const context = await browser.newContext();
    const lines = await inBatches(
      ids.flatMap((id) => VARIANTS.map((variant) => ({ id, variant }))),
      PAGES_AT_ONCE,
      async ({ id, variant }) => {
        const page = await context.newPage();
        try {
          return await checkStory(page, AxeBuilder, origin, id, variant);
        } finally {
          await page.close();
        }
      },
    );
    return lines.flat();
  } finally {
    await Promise.allSettled([browser?.close(), closeServer(server)]);
  }
}

/**
 * Runs the check from the command line.
 *
 * @param {string[]} argv The arguments after the script name.
 * @returns {Promise<number>} The exit code.
 */
export async function main(argv) {
  const folder = path.resolve(argv[0] ?? DEFAULT_FOLDER);
  const executablePath = chromiumExecutable(REPO);
  if (executablePath === undefined) {
    console.error(
      "Chromium is not installed: run `pnpm --filter @mapcairn/web run playwright:install` first.",
    );
    return 1;
  }
  const lines = await checkStorybook(folder, { executablePath });
  if (lines.length === 0) {
    console.log("Storybook accessibility check passed.");
    return 0;
  }
  console.error(lines.join("\n"));
  console.error(
    `\n${lines.length} accessibility violation(s) in the Storybook.`,
  );
  return 1;
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
