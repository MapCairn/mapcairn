// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Hydrates a server-rendered `MapView` in the repository's Playwright Chromium
 * under the strict Content-Security-Policy, with the part of its interface that
 * is fetched apart served, held back and refused, then prints what it saw. The
 * consumer check runs this in a child process (`consumerCheck.mjs`), so a
 * failure cannot leave a browser or a server behind.
 *
 *   node scripts/release/hydrationRun.mjs <built folder> <server bundle> <Chromium binary>
 *
 * The built folder is the client build of `consumer-hydration/`; the server
 * bundle is its server build, whose `render()` gives the markup this script
 * puts into the page, as a server does. The page may reach its own origin and
 * the one made-up style; every other request is refused and fails the run. The
 * Playwright is the one the repository already installs.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import {
  BROWSER_STYLE_URL,
  classifyRequest,
  consumerStyle,
  requestProblems,
  violationProblems,
} from "./browserLeg.mjs";
import { closeServer, serve } from "./browserRun.mjs";
import {
  heldProblems,
  interfaceChunk,
  isInterfaceChunkUrl,
  refusedProblems,
  servedProblems,
  splice,
} from "./hydrationLeg.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** How long the page may take to reach any state the run waits for, in ms. */
const WAIT_TIMEOUT = 30 * 1000;

/** What a refused file makes the browser and the page log, which is the run's point and no fault. */
const EXPECTED_WHEN_REFUSED = [
  /Failed to load resource/,
  /MapCairn could not load part of its interface/,
];

/** Records what the page reports about itself, from before its first script. */
const COLLECT_VIOLATIONS = `
  window.__violations = [];
  document.addEventListener("securitypolicyviolation", (event) => {
    window.__violations.push({
      violatedDirective: event.violatedDirective,
      blockedURI: event.blockedURI,
    });
  });
`;

/**
 * @typedef {object} Opened
 * @property {import("playwright-core").Page} page
 * @property {Promise<import("playwright-core").Route>} held The request for the interface file, once the page makes it and when it is held back.
 * @property {() => Promise<string[]>} problems What the page did wrong that no scenario looks for itself.
 */

/**
 * Opens the page in a fresh context. The interface file is passed through, or
 * held until the scenario decides what becomes of it.
 *
 * @param {import("playwright-core").Browser} browser
 * @param {string} origin
 * @param {string} chunk The interface file's name.
 * @param {"serve" | "hold"} mode
 * @param {RegExp[]} expectedErrors Console errors that are not a fault in this scenario.
 * @returns {Promise<Opened>}
 */
async function open(browser, origin, chunk, mode, expectedErrors) {
  const context = await browser.newContext({
    viewport: { width: 800, height: 600 },
    serviceWorkers: "block",
  });
  await context.addInitScript(COLLECT_VIOLATIONS);
  /** @type {string[]} */
  const requests = [];
  /** @type {string[]} */
  const consoleErrors = [];
  /** @type {string[]} */
  const pageErrors = [];
  context.on("request", (request) => requests.push(request.url()));
  /** @type {(route: import("playwright-core").Route) => void} */
  let arrived = () => undefined;
  const held = new Promise((resolve) => {
    arrived = resolve;
  });
  await context.route(
    (url) => isInterfaceChunkUrl(url.href, chunk),
    (route) => (mode === "hold" ? arrived(route) : route.continue()),
  );
  await context.route(
    (url) => classifyRequest(url.href, origin) !== "page",
    (route) => {
      if (route.request().url() !== BROWSER_STYLE_URL) {
        return route.abort("blockedbyclient");
      }
      return route.fulfill({
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(consumerStyle()),
      });
    },
  );
  const page = await context.newPage();
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !expectedErrors.some((expected) => expected.test(message.text()))
    ) {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
  return {
    page,
    held,
    problems: async () => {
      const reports = await page.evaluate(() => ({
        violations: /** @type {any} */ (window).__violations,
        recoverable: /** @type {any} */ (window).__reports.recoverable,
      }));
      return [
        ...violationProblems({
          violations: reports.violations,
          consoleErrors,
          pageErrors: [...pageErrors, ...reports.recoverable],
        }),
        ...requestProblems(requests, origin),
      ];
    },
  };
}

/**
 * Waits for the page to ask for the interface file.
 *
 * @param {Promise<import("playwright-core").Route>} held
 * @returns {Promise<import("playwright-core").Route>}
 * @throws When the page has not asked within the wait.
 */
function requested(held) {
  return Promise.race([
    held,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("the page never asked for the interface file")),
        WAIT_TIMEOUT,
      ),
    ),
  ]);
}

/**
 * Counts what the page holds of the interface.
 *
 * @param {import("playwright-core").Page} page
 */
async function count(page) {
  return {
    hosts: await page
      .locator('[data-map-host]:not([data-state="error"])')
      .count(),
    notices: await page.locator('[data-map-host][data-state="error"]').count(),
    canvases: await page.locator("canvas.maplibregl-canvas").count(),
    groups: await page.getByRole("radiogroup", { name: "Units" }).count(),
  };
}

/**
 * Waits until the engine has drawn into the server's region.
 *
 * @param {import("playwright-core").Page} page
 */
async function waitForMap(page) {
  await page
    .locator("[data-map-host] canvas.maplibregl-canvas")
    .waitFor({ timeout: WAIT_TIMEOUT });
}

/**
 * Waits until the segmented control is drawn.
 *
 * @param {import("playwright-core").Page} page
 */
async function waitForControl(page) {
  await page
    .getByRole("radiogroup", { name: "Units" })
    .waitFor({ timeout: WAIT_TIMEOUT });
}

/**
 * The file served: the page hydrates with no mismatch and draws the control.
 *
 * @param {import("playwright-core").Browser} browser
 * @param {string} origin
 * @param {string} chunk
 * @returns {Promise<string[]>}
 */
async function served(browser, origin, chunk) {
  const { page, problems } = await open(browser, origin, chunk, "serve", []);
  await waitForControl(page);
  await waitForMap(page);
  const seen = await count(page);
  return [...servedProblems(seen), ...(await problems())];
}

/**
 * The file held back: the server's map works with no control, then the control
 * appears when the file arrives, in the same region.
 *
 * @param {import("playwright-core").Browser} browser
 * @param {string} origin
 * @param {string} chunk
 * @returns {Promise<string[]>}
 */
async function heldBack(browser, origin, chunk) {
  const { page, held, problems } = await open(
    browser,
    origin,
    chunk,
    "hold",
    [],
  );
  const route = await requested(held);
  await waitForMap(page);
  const meanwhile = await count(page);
  await page.evaluate(() => {
    /** @type {any} */ (document.querySelector("[data-map-host]")).__kept =
      true;
  });
  await route.continue();
  await waitForControl(page);
  const after = await count(page);
  const sameRegion = await page.evaluate(
    () => /** @type {any} */ (document.querySelector("[data-map-host]")).__kept,
  );
  return [
    ...heldProblems({
      groupsWhileHeld: meanwhile.groups,
      canvasesWhileHeld: meanwhile.canvases,
      failedWhileHeld: meanwhile.notices > 0,
      groupsAfter: after.groups,
      canvasesAfter: after.canvases,
      sameRegion: sameRegion === true,
    }),
    ...(await problems()),
  ];
}

/**
 * The file refused after the map was drawn, with focus inside the view or on a
 * button outside it.
 *
 * @param {import("playwright-core").Browser} browser
 * @param {string} origin
 * @param {string} chunk
 * @param {boolean} focusWasInside
 * @returns {Promise<string[]>}
 */
async function refused(browser, origin, chunk, focusWasInside) {
  const { page, held, problems } = await open(
    browser,
    origin,
    chunk,
    "hold",
    EXPECTED_WHEN_REFUSED,
  );
  const route = await requested(held);
  await waitForMap(page);
  await (focusWasInside
    ? page.locator("[data-map-host]")
    : page.getByTestId("outside")
  ).focus();
  await route.abort("failed");
  await page
    .locator('[data-map-host][data-state="error"]')
    .waitFor({ timeout: WAIT_TIMEOUT });
  const seen = await count(page);
  const focus = await page.evaluate(() => ({
    onNotice:
      document.activeElement ===
      document.querySelector('[data-map-host][data-state="error"]'),
    stayed:
      document.activeElement ===
      document.querySelector('[data-testid="outside"]'),
    engine: /** @type {any} */ (window).__reports.engine,
  }));
  return [
    ...refusedProblems({
      focusWasInside,
      notices: seen.notices,
      canvases: seen.canvases,
      groups: seen.groups,
      focusOnNotice: focus.onNotice,
      focusStayed: focus.stayed,
      engineErrors: focus.engine,
    }),
    ...(await problems()),
  ];
}

/**
 * Hydrates the server's markup in Chromium three ways and checks each.
 *
 * @param {string} folder The built client page.
 * @param {string} serverBundle The built server entry, which exports `render`.
 * @param {string} executablePath Chromium.
 * @returns {Promise<string[]>} One line for each check that passed.
 * @throws When any run saw a problem, naming each.
 */
export async function hydrateServerRender(
  folder,
  serverBundle,
  executablePath,
) {
  const root = path.resolve(folder);
  const { render } = await import(
    pathToFileURL(path.resolve(serverBundle)).href
  );
  const page = path.join(root, "index.html");
  await writeFile(page, splice(await readFile(page, "utf8"), render()));
  const chunk = interfaceChunk(await readdir(path.join(root, "assets")));

  const { chromium } = createRequire(path.join(REPO, "package.json"))(
    "playwright-core",
  );
  const server = await serve(root);
  /** @type {import("playwright-core").Browser | undefined} */
  let browser;
  const stop = () => {
    void Promise.allSettled([browser?.close(), closeServer(server)]).finally(
      () => process.exit(1),
    );
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    browser = await chromium.launch({ executablePath });
    const { port } = /** @type {import("node:net").AddressInfo} */ (
      server.address()
    );
    const origin = `http://127.0.0.1:${port}`;
    const runs = [
      { name: "file served", run: () => served(browser, origin, chunk) },
      { name: "file held back", run: () => heldBack(browser, origin, chunk) },
      {
        name: "file refused, focus in the view",
        run: () => refused(browser, origin, chunk, true),
      },
      {
        name: "file refused, focus outside the view",
        run: () => refused(browser, origin, chunk, false),
      },
    ];
    /** @type {string[]} */
    const problems = [];
    // One after another, so no run slows the others' engine.
    for (const { name, run } of runs) {
      /** @type {string[]} */
      let found;
      try {
        found = await run();
      } catch (error) {
        found = [error instanceof Error ? error.message : String(error)];
      } finally {
        // Ends the run's map and any request it still holds before the next starts.
        await Promise.all(browser.contexts().map((context) => context.close()));
      }
      for (const problem of found) {
        problems.push(`${name}: ${problem}`);
      }
    }
    if (problems.length > 0) {
      throw new Error(problems.join("\n"));
    }
    return [
      "the server's markup hydrated with the interface file served, with no mismatch, one map and the segmented control drawn once: ok",
      "with the file held back the map worked with no control and no notice, and the control appeared in the same region when it arrived: ok",
      "with the file refused the notice replaced the view and the host was told once with interface-load-failed: ok",
      "the notice took focus only when the focused element went with the view: ok",
      "no Content-Security-Policy violation, unexpected console error or uncaught error, and no request beyond the page's origin and the made-up style: ok",
    ];
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    await browser?.close();
    await closeServer(server);
  }
}

if (isEntryPoint(import.meta.url)) {
  try {
    const lines = await hydrateServerRender(
      process.argv[2] ?? "",
      process.argv[3] ?? "",
      process.argv[4] ?? "",
    );
    process.stdout.write(JSON.stringify(lines));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  process.exit();
}
