// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Compares the speed of two builds of the playground with the processor
 * throttled: first render, and the time to open the sheet and turn on a layer.
 * It follows the "Ground rules" of the performance guide: one machine, the two
 * builds interleaved, medians with the range.
 *
 *   pnpm --filter @mapcairn/web run measure:speed --base <address> --change <address>
 *
 * @remarks Serve each build first, from its own checkout, on a port of its own:
 * `MAPCAIRN_E2E_PORT=<port> pnpm --filter @mapcairn/web run start`. The script knows
 * nothing about how either was built, so the same command compares any two
 * commits. Basemap styles and tiles are answered by the browser tests' mocks
 * and every other request to another host is refused, so no figure depends on
 * a network. Each run has a new browser context with
 * an empty cache, as on a first visit. The pages are found by role, name and
 * `data-testid`, which the move of the interface to Lit keeps.
 */
import {
  type Browser,
  type CDPSession,
  chromium,
  devices,
  type Page,
} from "@playwright/test";
import {
  GEOCODER_RESULT,
  GEOCODER_SEARCH_PATTERN,
  mockThirdPartyServices,
} from "../../e2e/support/network";
import {
  type Build,
  type MeasureOptions,
  measureOptions,
  runOrder,
  type Sample,
  summaryTable,
} from "./summary";

/** How long one step may take on a throttled processor. */
const STEP_TIMEOUT_MS = 60_000;

const BITS_PER_KILOBIT = 1000;
const BITS_PER_BYTE = 8;

const FIRST_PAINT = "First contentful paint";
const LARGEST_PAINT = "Largest contentful paint";
const INTERFACE = "Interface drawn";
const MAP_SETTLED = "Map settled";
const SEARCH = "Search: the map starts moving";
const OPEN_SHEET = "Open the sheet";
const LAYER_ON = "Turn on a layer";
const OPEN_SETTINGS = "Open Settings";

const MEASURES = [
  FIRST_PAINT,
  LARGEST_PAINT,
  INTERFACE,
  MAP_SETTLED,
  SEARCH,
  OPEN_SHEET,
  LAYER_ON,
  OPEN_SETTINGS,
];

/** The bar's buttons, by the control focus returns to, and the sheet. */
const SETTINGS_BUTTON =
  '[data-testid="tool-bar"] button[data-focus-target="settings"]';
const MAP_OPTIONS_BUTTON =
  '[data-testid="tool-bar"] button[data-focus-target="layers"]';
const SHEET = '[data-testid="map-options-sheet"]';

/** The search box and its button. */
const SEARCH_INPUT = '[data-testid="location-search-input"]';
const SEARCH_BUTTON = '[data-testid="location-search-submit"]';
const SEARCH_TEXT = "soweto";

/** Notes, from before the page's own script runs, when the chrome appeared. */
function noteWhenDrawn(settings: string) {
  const seen = window as unknown as {
    __drawn?: number;
    __settled?: number;
    __largestPaint?: number;
  };
  new PerformanceObserver((list) => {
    seen.__largestPaint = list.getEntries().at(-1)?.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  const observer = new MutationObserver(() => {
    if (document.querySelector(settings)) {
      seen.__drawn ??= performance.now();
    }
    if (document.querySelector('[data-map-host][aria-busy="false"]')) {
      seen.__settled ??= performance.now();
      observer.disconnect();
    }
  });
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
  });
}

/**
 * The time from a click until what it should draw is in the page and a frame
 * has followed, measured in the page so no protocol round trip is counted.
 */
function timeFromClick(
  page: Page,
  click: string,
  drawn: { selector: string; count: number; gone?: boolean },
): Promise<number> {
  return page.evaluate(
    async ({ from, until, timeout }) => {
      const target = document.querySelector<HTMLElement>(from);
      if (target === null) {
        throw new Error(`Nothing to click at ${from}`);
      }
      // No named function in here: the TypeScript runner wraps one in a
      // helper the page does not have.
      const start = performance.now();
      target.click();
      while (
        until.gone
          ? document.querySelector(until.selector) !== null
          : document.querySelectorAll(until.selector).length < until.count
      ) {
        if (performance.now() - start > timeout) {
          throw new Error(`${until.selector} did not appear`);
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return performance.now() - start;
    },
    { from: click, until: drawn, timeout: STEP_TIMEOUT_MS },
  );
}

/** Holds the page to the processor, and the link if one is asked for. */
async function slowDown(
  session: CDPSession,
  { throttle, network }: MeasureOptions,
): Promise<void> {
  await session.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  if (network !== undefined) {
    const bytesPerSecond = (network.kbps * BITS_PER_KILOBIT) / BITS_PER_BYTE;
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: network.latencyMs,
      downloadThroughput: bytesPerSecond,
      uploadThroughput: bytesPerSecond,
    });
  }
}

/** What the figures were taken with, for the line above the table. */
function conditions({ throttle, network, rounds }: MeasureOptions): string {
  const link =
    network === undefined
      ? "the network not slowed"
      : `a ${network.kbps} kbit/s link with ${network.latencyMs} ms added to each request`;
  return `Pixel 7 viewport, processor ${throttle} times slower, ${link}, ${rounds} rounds, interleaved`;
}

async function measureOnce(
  browser: Browser,
  address: string,
  options: MeasureOptions,
): Promise<Sample> {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  try {
    const page = await context.newPage();
    // Registered first, so the mocks below answer before it: nothing else
    // leaves the machine, such as the layer's request to its provider.
    const own = new URL(address).host;
    await page.route(
      (url) => url.host !== own,
      (route) => route.abort(),
    );
    await mockThirdPartyServices(page);
    // The page is another origin than the geocoder, so its answer needs the
    // header a real one sends.
    await page.route(GEOCODER_SEARCH_PATTERN, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify([GEOCODER_RESULT]),
      }),
    );
    await page.addInitScript(noteWhenDrawn, SETTINGS_BUTTON);
    await slowDown(await context.newCDPSession(page), options);
    await page.goto(new URL("/map", address).href, {
      timeout: STEP_TIMEOUT_MS,
    });
    await page.waitForFunction(
      () => (window as unknown as { __settled?: number }).__settled,
      undefined,
      { timeout: STEP_TIMEOUT_MS },
    );
    const loaded = await page.evaluate(() => {
      const seen = window as unknown as {
        __drawn: number;
        __settled: number;
        __largestPaint?: number;
      };
      return {
        paint:
          performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime ?? Number.NaN,
        largest: seen.__largestPaint ?? Number.NaN,
        drawn: seen.__drawn,
        settled: seen.__settled,
      };
    });
    // The page goes quiet before the first click is timed.
    await page.waitForLoadState("networkidle", { timeout: STEP_TIMEOUT_MS });
    const openSheet = await timeFromClick(page, MAP_OPTIONS_BUTTON, {
      selector: `${SHEET} [role="switch"]`,
      count: 1,
    });
    const layerOn = await timeFromClick(
      page,
      `${SHEET} [data-testid^="layer-"] [role="switch"]`,
      { selector: '[data-testid^="layer-status-"]', count: 1 },
    );
    // Settings holds the segmented controls, the first part drawn by Lit.
    const openSettings = await timeFromClick(page, SETTINGS_BUTTON, {
      selector: `${SHEET} [role="radiogroup"] [aria-checked="true"]`,
      count: 2,
    });
    await page.locator(SEARCH_INPUT).click();
    await page.keyboard.type(SEARCH_TEXT);
    // The button flies to the first place found: the map's zoom leaves what it was.
    const zoomBefore = await page
      .locator("[data-map-host]")
      .getAttribute("data-zoom");
    const search = await timeFromClick(page, SEARCH_BUTTON, {
      selector: `[data-map-host][data-zoom="${zoomBefore}"]`,
      count: 0,
      gone: true,
    });
    return {
      [FIRST_PAINT]: loaded.paint,
      [LARGEST_PAINT]: loaded.largest,
      [INTERFACE]: loaded.drawn,
      [MAP_SETTLED]: loaded.settled,
      [SEARCH]: search,
      [OPEN_SHEET]: openSheet,
      [LAYER_ON]: layerOn,
      [OPEN_SETTINGS]: openSettings,
    };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const options = measureOptions(process.argv.slice(2));
  const samples: Record<Build, Sample[]> = { base: [], change: [] };
  const browser = await chromium.launch();
  try {
    // One unmeasured visit to each, so neither server's first answer counts.
    for (const build of ["base", "change"] as const) {
      await measureOnce(browser, options[build], options);
    }
    for (const build of runOrder(options.rounds)) {
      samples[build].push(await measureOnce(browser, options[build], options));
    }
    console.log(`Chromium ${browser.version()}, ${conditions(options)}.\n`);
    console.log(summaryTable(MEASURES, samples));
  } finally {
    await browser.close();
  }
}

await main();
