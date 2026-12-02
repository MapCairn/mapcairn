// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Serves the built page of a framework example under the strict
 * Content-Security-Policy, drives it in the repository's Playwright Chromium
 * and prints what it saw. The consumer check runs this in a child process
 * (`frameworkCheck.mjs`), so a failure cannot leave a browser or a server
 * behind: the process closes both either way. One driver serves every
 * framework, because each example follows one page contract:
 *
 * - a `<mapcairn-map>` with a button named "Zoom to 5" that changes state the
 *   framework binds to the element's `zoom`;
 * - an element with `data-testid="reported-zoom"` that shows the zoom the
 *   framework's listener for `mapcairn-view-change` received;
 * - a button named "Turn on the cairns layer" that calls `setLayerEnabled`;
 * - `basemaps`, `layers` and `services` bound as properties, with a basemap
 *   whose style is `/style.json`, which this driver answers.
 *
 *   node scripts/release/frameworkRun.mjs <built folder> <Chromium binary>
 *
 * The server listens on 127.0.0.1 only, on a port the system picks. The page
 * may reach its own origin; every other request is refused and fails the run.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import {
  classifyRequest,
  consumerStyle,
  requestProblems,
  violationProblems,
} from "./browserLeg.mjs";
import {
  COLLECT_VIOLATIONS,
  closeServer,
  drawnFrameProblems,
  serve,
} from "./browserRun.mjs";
import {
  FRAMEWORK_LAYER_ID,
  FRAMEWORK_ZOOM,
  pageProblems,
} from "./frameworkLeg.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** How long the map may take to draw, in ms. */
const DRAW_TIMEOUT = 30 * 1000;

/** How long a framework's binding or listener may take to answer a click, in ms. */
const REACTION_TIMEOUT = 10 * 1000;

/** The path the page's one basemap names, which the driver answers. */
const STYLE_PATH = "/style.json";

/** Records each `mapcairn-error` any element sends, from before the page's first script. */
const COLLECT_ERRORS = `
  window.__errors = [];
  document.addEventListener("mapcairn-error", (event) => {
    const { detail } = event;
    window.__errors.push("reason" in detail ? detail.reason : detail.kind);
  }, true);
`;

/**
 * Reads what the page reports about its element, as `pageProblems` takes it.
 *
 * @param {import("playwright-core").Page} page
 * @returns {Promise<import("./frameworkLeg.mjs").PageReport>}
 */
function readReport(page) {
  return page.evaluate(
    ({ layerId }) => {
      const element = /** @type {any} */ (
        document.querySelector("mapcairn-map")
      );
      const layer = element?.layersState
        ?.getState()
        .layers.find((/** @type {{ id: string }} */ one) => one.id === layerId);
      return {
        defined: customElements.get("mapcairn-map") !== undefined,
        basemapsAreAnArray: Array.isArray(element?.basemaps),
        basemapsAreAnAttribute: element?.hasAttribute("basemaps") ?? false,
        layersAreAnArray: Array.isArray(element?.layers),
        layersAreAnAttribute: element?.hasAttribute("layers") ?? false,
        reportedZoom:
          document.querySelector('[data-testid="reported-zoom"]')
            ?.textContent ?? "",
        elementZoom: element?.view?.zoom ?? null,
        layer: layer ?? null,
        errors: /** @type {any} */ (window).__errors,
      };
    },
    { layerId: FRAMEWORK_LAYER_ID },
  );
}

/**
 * Draws the built page and checks it.
 *
 * @param {string} folder The built page.
 * @param {string} executablePath Chromium.
 * @returns {Promise<string[]>} One line for each check that passed.
 * @throws When anything the contract needs is missing, naming each problem.
 */
export async function drawFramework(folder, executablePath) {
  const { chromium } = createRequire(path.join(REPO, "package.json"))(
    "playwright-core",
  );
  const server = await serve(path.resolve(folder));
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
    const context = await browser.newContext({
      viewport: { width: 800, height: 600 },
      serviceWorkers: "block",
    });
    await context.addInitScript(COLLECT_VIOLATIONS);
    await context.addInitScript(COLLECT_ERRORS);

    /** @type {string[]} */
    const requests = [];
    /** @type {string[]} */
    const workers = [];
    /** @type {string[]} */
    const consoleErrors = [];
    /** @type {string[]} */
    const pageErrors = [];
    context.on("request", (request) => requests.push(request.url()));
    await context.route(
      (url) => classifyRequest(url.href, origin) !== "page",
      (route) => route.abort("blockedbyclient"),
    );
    await context.route(`${origin}${STYLE_PATH}`, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(consumerStyle()),
      }),
    );
    const page = await context.newPage();
    page.on("worker", (worker) => workers.push(worker.url()));
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto(`${origin}/`, { waitUntil: "load" });

    const host = page.locator("[data-map-host]");
    try {
      await page.waitForFunction(
        () => {
          const region = document.querySelector("[data-map-host]");
          return (
            region !== null &&
            (region.getAttribute("data-state") === "error" ||
              (region.getAttribute("aria-busy") === "false" &&
                region.querySelector("canvas.maplibregl-canvas") !== null))
          );
        },
        undefined,
        { timeout: DRAW_TIMEOUT },
      );
    } catch (error) {
      throw new Error(
        [
          `the map neither loaded nor reported an error within ${DRAW_TIMEOUT / 1000} s`,
          ...violationProblems({
            violations: await page.evaluate(
              () => /** @type {any} */ (window).__violations,
            ),
            consoleErrors,
            pageErrors,
          }),
          `requests: ${requests.join(", ")}`,
          error instanceof Error ? error.message : String(error),
        ].join("\n"),
      );
    }

    /** @type {string[]} */
    const problems = [];
    if ((await host.getAttribute("data-state")) === "error") {
      problems.push("the map reported an engine error instead of loading");
    } else {
      problems.push(...(await drawnFrameProblems(page, host)));
    }

    await page
      .getByRole("button", { name: `Zoom to ${FRAMEWORK_ZOOM}` })
      .click();
    await page
      .getByTestId("reported-zoom")
      .filter({ hasText: String(FRAMEWORK_ZOOM) })
      .waitFor({ timeout: REACTION_TIMEOUT })
      .catch(() => undefined);
    await page
      .getByRole("button", { name: "Turn on the cairns layer" })
      .click();
    await page
      .waitForFunction(
        (layerId) =>
          /** @type {any} */ (
            document.querySelector("mapcairn-map")
          )?.layersState
            ?.getState()
            .layers.some(
              (/** @type {{ id: string, enabled: boolean }} */ layer) =>
                layer.id === layerId && layer.enabled,
            ),
        FRAMEWORK_LAYER_ID,
        { timeout: REACTION_TIMEOUT },
      )
      .catch(() => undefined);

    problems.push(...pageProblems(await readReport(page)));
    if (!workers.some((url) => url.startsWith(`blob:${origin}/`))) {
      problems.push(
        "the engine's worker did not start from a blob of the page",
      );
    }
    problems.push(
      ...requestProblems(requests, origin),
      ...violationProblems({
        violations: await page.evaluate(
          () => /** @type {any} */ (window).__violations,
        ),
        consoleErrors,
        pageErrors,
      }),
    );
    if (problems.length > 0) {
      throw new Error(problems.join("\n"));
    }
    return [
      "the element was defined before the page mounted, and drew a frame whose pixel is the style's background colour: ok",
      `basemaps and layers reached the element as properties, and binding the zoom to ${FRAMEWORK_ZOOM} moved the map and came back through mapcairn-view-change: ok`,
      `${FRAMEWORK_LAYER_ID} was listed by layersState and on after setLayerEnabled: ok`,
      "no request went anywhere but the page's own origin, and no Content-Security-Policy violation, console error, uncaught error or mapcairn-error: ok",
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
    const lines = await drawFramework(
      process.argv[2] ?? "",
      process.argv[3] ?? "",
    );
    process.stdout.write(JSON.stringify(lines));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  process.exit();
}
