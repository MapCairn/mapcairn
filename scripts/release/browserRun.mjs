// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Serves a built page under the strict Content-Security-Policy and draws it in
 * the repository's Playwright Chromium, then prints what it saw. The consumer
 * check runs this in a child process (`consumerCheck.mjs`), so a failure
 * cannot leave a browser or a server behind: the process closes both either
 * way.
 *
 *   node scripts/release/browserRun.mjs <built folder> <Chromium binary>
 *
 * The server listens on 127.0.0.1 only, on a port the system picks. The page
 * may reach its own origin and the one made-up style, which the browser's
 * routes answer; every other request is refused and fails the run. The
 * Playwright is the one the repository already installs; this script adds no
 * dependency.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import {
  BROWSER_STYLE_URL,
  browserPolicy,
  classifyRequest,
  colourProblems,
  consumerStyle,
  contentTypeOf,
  decodePng,
  earlyRequestProblems,
  engineStyleProblems,
  MAP_BACKGROUND,
  pixelAt,
  requestProblems,
  staticFile,
  violationProblems,
  workerProblems,
} from "./browserLeg.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** How long the map may take to load its style and draw, in ms. */
const DRAW_TIMEOUT = 30 * 1000;

/** The size of the browser window every leg draws in. */
const VIEWPORT = { width: 800, height: 600 };

/** Records what the page reports about itself, from before its first script. */
const COLLECT_VIOLATIONS = `
  /** @type {any} */ (window).__violations = [];
  document.addEventListener("securitypolicyviolation", (event) => {
    /** @type {any} */ (window).__violations.push({
      violatedDirective: event.violatedDirective,
      blockedURI: event.blockedURI,
    });
  });
`;

/**
 * Starts a static server for a folder, with the policy on every response.
 *
 * @param {string} root
 * @param {string} [policy] The Content-Security-Policy to send; the leg's own by default.
 * @returns {Promise<import("node:http").Server>} Listening on a free port.
 */
export function serve(root, policy = browserPolicy()) {
  const server = createServer(async (request, response) => {
    const file = staticFile(root, request.url ?? "/");
    try {
      if (file === undefined) {
        throw new Error("outside the folder");
      }
      const body = await readFile(file);
      response.writeHead(200, {
        "content-type": contentTypeOf(file),
        "content-security-policy": policy,
        "x-content-type-options": "nosniff",
      });
      response.end(body);
    } catch {
      response.writeHead(404, { "content-security-policy": policy });
      response.end("Not found");
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

/**
 * Stops a server and drops its open connections, so it cannot wait on a
 * keep-alive socket.
 *
 * @param {import("node:http").Server} server
 * @returns {Promise<void>}
 */
export function closeServer(server) {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

/**
 * The problems with the frame the engine drew: its canvas has a size, and a
 * pixel of the map region, away from the point the style draws, has the
 * style's background colour.
 *
 * @param {import("playwright-core").Page} page
 * @param {import("playwright-core").Locator} host The map region.
 * @returns {Promise<string[]>}
 */
async function drawnFrameProblems(page, host) {
  const canvas = await page.locator("canvas.maplibregl-canvas").boundingBox();
  const region = await host.boundingBox();
  if (canvas === null || canvas.width === 0 || canvas.height === 0) {
    return ["the engine's canvas has no size"];
  }
  if (region === null) {
    return ["the map region has no box"];
  }
  // Two animation frames after the engine reports idle, so the frame is on
  // screen. The pixel is read from a screenshot because the engine's default
  // is `preserveDrawingBuffer: false`, so the page cannot read the canvas
  // back; `colourProblems` allows a small rounding difference, which a
  // byte-for-byte comparison with a reference render would not.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const shot = await page.screenshot({
    clip: { x: region.x + 8, y: region.y + 8, width: 1, height: 1 },
  });
  return colourProblems(pixelAt(decodePng(shot), 0, 0), MAP_BACKGROUND);
}

/**
 * @typedef {object} WatchedPage
 * @property {string} origin The page's own origin.
 * @property {import("playwright-core").BrowserContext} context
 * @property {import("playwright-core").Page} page A page that has not navigated yet.
 * @property {string[]} requests The URL of every request the browser made.
 * @property {string[]} workers The URL of every worker the page started.
 * @property {string[]} consoleErrors The text of each console error.
 * @property {string[]} pageErrors The message of each uncaught error.
 */

/**
 * Runs `body` against a new page of the built folder in Chromium, with a
 * server for the folder under the strict policy, the page's reports collected
 * and every request to another origin routed to `outside` (refused unless it
 * says otherwise). Whatever happens, the browser and the server are closed,
 * and a SIGINT or SIGTERM closes both before the process exits.
 *
 * @template T
 * @param {{ folder: string, executablePath: string, initScripts?: string[], outside?: (route: import("playwright-core").Route) => unknown }} options
 *   `initScripts` run in the page before its own scripts, after
 *   {@link COLLECT_VIOLATIONS}; `outside` answers a request that is not the
 *   page's own origin.
 * @param {(watched: WatchedPage) => Promise<T>} body
 * @returns {Promise<T>} What `body` returned.
 */
export async function withWatchedPage(options, body) {
  const { chromium } = createRequire(path.join(REPO, "package.json"))(
    "playwright-core",
  );
  const server = await serve(path.resolve(options.folder));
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
    browser = await chromium.launch({
      executablePath: options.executablePath,
    });
    const { port } = /** @type {import("node:net").AddressInfo} */ (
      server.address()
    );
    const origin = `http://127.0.0.1:${port}`;
    const context = await browser.newContext({
      viewport: VIEWPORT,
      serviceWorkers: "block",
    });
    for (const script of [COLLECT_VIOLATIONS, ...(options.initScripts ?? [])]) {
      await context.addInitScript(script);
    }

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
      (route) =>
        options.outside === undefined
          ? route.abort("blockedbyclient")
          : options.outside(route),
    );
    const page = await context.newPage();
    page.on("worker", (worker) => workers.push(worker.url()));
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    return await body({
      origin,
      context,
      page,
      requests,
      workers,
      consoleErrors,
      pageErrors,
    });
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    await browser?.close();
    await closeServer(server);
  }
}

/**
 * Waits for the map region to draw its canvas or report an error, then reads
 * the frame.
 *
 * @param {WatchedPage} watched
 * @returns {Promise<{ failed: boolean, problems: string[] }>} Whether the
 *   engine reported an error, and the problems with what it drew.
 * @throws When the region does so within {@link DRAW_TIMEOUT}, with what the page reported.
 */
export async function waitForDrawnMap({
  page,
  requests,
  consoleErrors,
  pageErrors,
}) {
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
    const reported = await page.evaluate(
      () => /** @type {any} */ (window).__violations,
    );
    throw new Error(
      [
        `the map neither loaded nor reported an error within ${DRAW_TIMEOUT / 1000} s`,
        ...violationProblems({
          violations: reported,
          consoleErrors,
          pageErrors,
        }),
        `requests: ${requests.join(", ")}`,
        error instanceof Error ? error.message : String(error),
      ].join("\n"),
    );
  }
  const failed = (await host.getAttribute("data-state")) === "error";
  return {
    failed,
    problems: failed
      ? ["the map reported an engine error instead of loading"]
      : await drawnFrameProblems(page, host),
  };
}

/**
 * Draws the built page and checks it.
 *
 * @param {string} folder The built page.
 * @param {string} executablePath Chromium.
 * @returns {Promise<string[]>} One line for each check that passed.
 * @throws When anything the leg looks for is missing, naming each problem.
 */
export function drawRealMap(folder, executablePath) {
  return withWatchedPage(
    {
      folder,
      executablePath,
      outside: (route) => {
        if (route.request().url() !== BROWSER_STYLE_URL) {
          return route.abort("blockedbyclient");
        }
        return route.fulfill({
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify(consumerStyle()),
        });
      },
    },
    checkRealMap,
  );
}

/**
 * The checks of {@link drawRealMap}, on its watched page.
 *
 * @param {WatchedPage} watched
 * @returns {Promise<string[]>} One line for each check that passed.
 * @throws When anything the leg looks for is missing, naming each problem.
 */
async function checkRealMap(watched) {
  const { origin, page, requests, workers, consoleErrors, pageErrors } =
    watched;
  await page.goto(`${origin}/`, { waitUntil: "load" });
  const early = [...requests];
  await page.getByRole("button", { name: "Draw the map" }).click();

  const { failed, problems } = await waitForDrawnMap(watched);

  const styles = await page.evaluate(() => {
    const container = document.querySelector("[data-map-host] .maplibregl-map");
    const controls = document.querySelector(
      "[data-map-host] .maplibregl-control-container",
    );
    const probe = document.querySelector('[data-testid="background-probe"]');
    return {
      container: container && getComputedStyle(container).backgroundColor,
      probe: probe && getComputedStyle(probe).backgroundColor,
      controls: controls && getComputedStyle(controls).display,
      violations: /** @type {any} */ (window).__violations,
    };
  });
  if (!failed) {
    problems.push(...engineStyleProblems(styles));
  }

  problems.push(
    ...earlyRequestProblems(early, origin),
    ...requestProblems(requests, origin),
    ...workerProblems(workers, origin),
    ...violationProblems({
      violations: styles.violations,
      consoleErrors,
      pageErrors,
    }),
  );
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  return [
    "the page's request log is empty of the style, the engine and the worker until the page gives the adapter a basemap: ok",
    "the engine's worker came from the page's own origin, and no request went anywhere but that origin and the made-up style: ok",
    "the style loaded, the map drew a frame whose pixel is the style's background colour, and the canvas has a size: ok",
    "the engine container has the map background token and no engine control shows: ok",
    "no Content-Security-Policy violation, console error or uncaught error: ok",
  ];
}

if (isEntryPoint(import.meta.url)) {
  try {
    const lines = await drawRealMap(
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
