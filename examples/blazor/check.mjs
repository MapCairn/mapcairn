// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Drives the published Blazor app in Chromium and prints what each case did.
 * Every request to another origin is answered here, so the run needs no
 * network and no provider sees it. The exit code is 1 when a case fails.
 *
 *   node copyFiles.mjs
 *   dotnet publish MapCairnBlazor/MapCairnBlazor.csproj -c Release -o dist
 *   dotnet dist/MapCairnBlazor.dll --urls http://127.0.0.1:5871
 *   node check.mjs http://127.0.0.1:5871
 *
 * The browser is the Playwright Chromium the repository already installs.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openFreeMapResponse } from "../../scripts/release/openFreeMapFixtures.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const { chromium } = createRequire(path.join(REPO, "package.json"))(
  "playwright-core",
);

/** How long a map or a component may take to come up, in ms. */
const DRAW_TIMEOUT = 30 * 1000;
/** How long an event may take to reach C# and show, in ms. */
const EVENT_TIMEOUT = 10 * 1000;
/** How many times the enhanced navigation goes there and back. */
const NAVIGATION_ROUNDS = 12;
/** How often Auto is given a chance to pick WebAssembly. */
const AUTO_ATTEMPTS = 30;
/** The pause between those chances, in ms. */
const AUTO_PAUSE = 1000;
/** The browser's size. */
const VIEWPORT = { width: 1000, height: 800 };

const base = process.argv[2];
if (base === undefined) {
  console.error("usage: node check.mjs <base url>");
  process.exit(2);
}
const siteOrigin = new URL(base).origin;

/** Every problem of every case, so the exit code can say there were some. */
const failures = [];

/** Prints one line for a case and keeps its problems. */
function report(name, problems) {
  console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${name}`);
  for (const problem of problems) {
    console.log(`       ${problem}`);
    failures.push(`${name}: ${problem}`);
  }
}

/** Counts how often the element is defined, so a second copy of the module shows. */
function recordDefinitions() {
  window.__definitions = [];
  const define = customElements.define.bind(customElements);
  customElements.define = (name, ...rest) => {
    window.__definitions.push(name);
    return define(name, ...rest);
  };
}

/** Whether a console message is one the cases should read. */
function isNoteworthy(message) {
  // The software renderer headless Chromium uses reports GPU stalls, and the
  // element logs the one mistake the interactive cases make on purpose.
  return (
    ["error", "warning"].includes(message.type()) &&
    !/GL Driver Message|"not-a-basemap" is not offered/.test(message.text())
  );
}

/**
 * Opens a page of the app. Other origins are answered by the fixtures, and what
 * the page says in its console, its errors and its responses is kept.
 */
async function openPage(browser, route) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    serviceWorkers: "block",
  });
  await context.addInitScript(recordDefinitions);
  const responses = [];
  const messages = [];
  const pageErrors = [];
  context.on("response", (response) =>
    responses.push({
      url: response.url(),
      status: response.status(),
      type: response.headers()["content-type"] ?? "",
    }),
  );
  await context.route(
    (url) => url.origin !== siteOrigin && !/^(data|blob):/.test(url.href),
    (request) => {
      const answer = openFreeMapResponse(request.request().url());
      if (answer === undefined) {
        return request.abort("blockedbyclient");
      }
      return request.fulfill({
        contentType: answer.contentType,
        headers: { "access-control-allow-origin": "*" },
        body: answer.body,
      });
    },
  );
  const page = await context.newPage();
  page.on("console", (message) => {
    if (isNoteworthy(message)) {
      messages.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(new URL(route, base).href, { waitUntil: "load" });
  return { context, page, responses, messages, pageErrors };
}

/** The problems with `count` maps that should be drawn: each has a canvas of some size. */
async function drawnProblems(page, count) {
  try {
    await page.waitForFunction(
      (expected) =>
        [...document.querySelectorAll("mapcairn-map")].filter((element) =>
          [...element.querySelectorAll("canvas.maplibregl-canvas")].some(
            (canvas) => canvas.width > 0 && canvas.height > 0,
          ),
        ).length === expected,
      count,
      { timeout: DRAW_TIMEOUT },
    );
  } catch {
    return [`${count} map(s) did not draw a canvas`];
  }
  return [];
}

/** Waits for the component to be interactive, as an empty list or one problem. */
async function interactiveWaitProblems(page) {
  try {
    await page
      .getByTestId("interactive")
      .filter({ hasText: "True" })
      .waitFor({ timeout: DRAW_TIMEOUT });
  } catch {
    return ["the component never became interactive"];
  }
  return [];
}

/**
 * The problems with what the page took from /mapcairn/: each file answered 200
 * with the right media type under a fingerprinted name, and each lazily loaded
 * file requested once. Chromium fetches a module script twice when the import
 * map carries an integrity value for it, so the two entry scripts may repeat.
 */
function fileProblems(responses) {
  const files = responses.filter(({ url }) =>
    new URL(url).pathname.startsWith("/mapcairn/"),
  );
  const problems = [];
  const seen = new Set();
  for (const { url, status, type } of files) {
    const name = new URL(url).pathname;
    const expected = name.endsWith(".css") ? /^text\/css/ : /^text\/javascript/;
    if (status !== 200) {
      problems.push(`${name} answered ${status}`);
    }
    if (!expected.test(type)) {
      problems.push(`${name} was served as ${type}`);
    }
    if (!/\.[a-z0-9]{10}\.(js|css)$/.test(name)) {
      problems.push(`${name} was requested without a fingerprint`);
    }
    if (
      seen.has(name) &&
      /\/browser-(?!element\.)[\w-]+\.[a-z0-9]{10}\.js$/.test(name)
    ) {
      problems.push(`${name} was requested twice`);
    }
    seen.add(name);
  }
  if (!files.some(({ url }) => /browser-elements?-/.test(url))) {
    problems.push("the element's lazily loaded file was never requested");
  }
  return problems;
}

/** What the page and its console said that a case should not have seen. */
function noiseOf({ pageErrors, messages }) {
  return [...pageErrors, ...messages];
}

/** Static server rendering: one map, from fingerprinted files, the element defined once. */
async function staticCase(browser) {
  const seen = await openPage(browser, "/");
  const problems = await drawnProblems(seen.page, 1);
  const definitions = await seen.page.evaluate(
    () => window.__definitions.filter((name) => name === "mapcairn-map").length,
  );
  if (definitions !== 1) {
    problems.push(`the element was defined ${definitions} times`);
  }
  problems.push(...fileProblems(seen.responses), ...noiseOf(seen));
  report(
    "static server rendering draws one map from fingerprinted files",
    problems,
  );
  await seen.context.close();
}

/** Goes to the Options page and back, by the links, so the navigation is enhanced. */
async function roundTrip(page) {
  await page.getByRole("link", { name: "Options" }).click();
  await page.getByRole("heading", { name: "Options from Razor" }).waitFor();
  await page.getByRole("link", { name: "Static" }).click();
  await page
    .getByRole("heading", { name: "Static server rendering" })
    .waitFor();
}

/** Enhanced navigation away from a map and back, again and again, leaves one drawn map and no leak. */
async function navigationCase(browser) {
  const seen = await openPage(browser, "/");
  await drawnProblems(seen.page, 1);
  await seen.page.evaluate(() => {
    window.__kept = true;
  });
  const problems = [];
  for (let round = 0; round < NAVIGATION_ROUNDS; round++) {
    await roundTrip(seen.page);
  }
  if (!(await seen.page.evaluate(() => window.__kept === true))) {
    problems.push("the page was reloaded, so the navigation was not enhanced");
  }
  problems.push(...(await drawnProblems(seen.page, 1)));
  const canvases = await seen.page.locator("canvas.maplibregl-canvas").count();
  if (canvases !== 1) {
    problems.push(`${canvases} canvases are in the page after the last visit`);
  }
  problems.push(...noiseOf(seen));
  report(
    `enhanced navigation, ${NAVIGATION_ROUNDS} round trips, leaves one drawn map`,
    problems,
  );
  await seen.context.close();
}

/** An object as a Razor attribute is text; JSON set by a module is a property. */
async function optionsCase(browser) {
  const seen = await openPage(browser, "/options");
  const problems = await drawnProblems(seen.page, 2);
  const read = await seen.page.evaluate(() => {
    const [attribute, json] = document.querySelectorAll("mapcairn-map");
    return {
      attributeProperty: attribute.about ?? null,
      attributeText: attribute.getAttribute("about"),
      jsonProperty: json.about?.heading ?? null,
    };
  });
  if (read.attributeProperty !== null) {
    problems.push("a Razor object attribute reached the element as a property");
  }
  if (!/AboutOptions/.test(read.attributeText ?? "")) {
    problems.push(`the Razor attribute holds ${read.attributeText}`);
  }
  if (read.jsonProperty !== "About this map") {
    problems.push("the JSON property did not reach the element");
  }
  problems.push(...noiseOf(seen));
  report(
    "static options: an object attribute is text, JSON set by a module is a property",
    problems,
  );
  await seen.context.close();
}

/** The JSON option is set again after an enhanced navigation to the page. */
async function optionsNavigationCase(browser) {
  const seen = await openPage(browser, "/");
  await drawnProblems(seen.page, 1);
  await seen.page.getByRole("link", { name: "Options" }).click();
  await seen.page
    .getByRole("heading", { name: "Options from Razor" })
    .waitFor();
  const problems = await drawnProblems(seen.page, 2);
  const heading = await seen.page.evaluate(
    () => document.querySelectorAll("mapcairn-map")[1].about?.heading ?? null,
  );
  if (heading !== "About this map") {
    problems.push("after an enhanced navigation the JSON property was not set");
  }
  problems.push(...noiseOf(seen));
  report("static options survive an enhanced navigation", problems);
  await seen.context.close();
}

/** Clicks the map, then moves it with the handle, and reads what C# shows. */
async function interactiveProblems(page, mode) {
  const problems = [];
  const text = (id) => page.getByTestId(id).textContent();
  if ((await text("render-mode")) !== mode) {
    problems.push(
      `the render mode is ${await text("render-mode")}, not ${mode}`,
    );
  }
  try {
    await page
      .getByTestId("about")
      .filter({ hasText: "About this map" })
      .waitFor({ timeout: EVENT_TIMEOUT });
  } catch {
    problems.push(`the About heading read back is ${await text("about")}`);
  }
  const box = await page
    .locator("canvas.maplibregl-canvas")
    .first()
    .boundingBox();
  if (box === null) {
    return [...problems, "no canvas to click"];
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  try {
    await page
      .getByTestId("click")
      .filter({ hasNotText: "none yet" })
      .waitFor({ timeout: EVENT_TIMEOUT });
  } catch {
    problems.push("the click event did not reach C#");
  }
  await page.getByRole("button", { name: "Move the map" }).click();
  try {
    await page
      .getByTestId("view")
      .filter({ hasText: "-33.90, 18.40" })
      .waitFor({ timeout: EVENT_TIMEOUT });
  } catch {
    problems.push(`the view event did not reach C# (${await text("view")})`);
  }
  if ((await text("error")) !== "none") {
    problems.push(`the map reported ${await text("error")}`);
  }
  // A basemap the map does not offer is a mistake in what the page gave, which
  // the element sends as mapcairn-error with an Error in its detail.
  await page.evaluate(() =>
    document.querySelector("mapcairn-map").chooseBasemap("not-a-basemap"),
  );
  try {
    await page
      .getByTestId("error")
      .filter({ hasText: "MapCairnError" })
      .waitFor({ timeout: EVENT_TIMEOUT });
  } catch {
    problems.push(`the error event did not reach C# (${await text("error")})`);
  }
  return problems;
}

/** Interactive Server and WebAssembly: options, events and the handle reach C#. */
async function interactiveCase(browser, route, mode) {
  const seen = await openPage(browser, route);
  const problems = [
    ...(await drawnProblems(seen.page, 1)),
    ...(await interactiveWaitProblems(seen.page)),
    ...(await interactiveProblems(seen.page, mode)),
  ];
  if (mode === "Server") {
    // Another interactive page by enhanced navigation: the map is drawn again
    // and C# hears it, in the other mode.
    await seen.page
      .getByRole("link", { name: "Interactive WebAssembly" })
      .click();
    await seen.page
      .getByRole("heading", { name: "Interactive WebAssembly" })
      .waitFor();
    problems.push(
      ...(await drawnProblems(seen.page, 1)),
      ...(await interactiveWaitProblems(seen.page)),
      ...(await interactiveProblems(seen.page, "WebAssembly")),
    );
  }
  problems.push(...noiseOf(seen));
  report(
    `interactive ${mode}: options, events and the handle reach C#`,
    problems,
  );
  await seen.context.close();
}

/** Leaves the Auto page and comes back until the runtime has downloaded and Auto picks it. */
async function waitForAutoWebAssembly(page, first) {
  let mode = first;
  for (
    let attempt = 0;
    attempt < AUTO_ATTEMPTS && mode !== "WebAssembly";
    attempt++
  ) {
    await page.getByRole("link", { name: "Static" }).click();
    await page
      .getByRole("heading", { name: "Static server rendering" })
      .waitFor();
    await page.waitForTimeout(AUTO_PAUSE);
    await page.getByRole("link", { name: "Auto", exact: true }).click();
    await page.getByTestId("interactive").filter({ hasText: "True" }).waitFor();
    mode = await page.getByTestId("render-mode").textContent();
  }
  return mode;
}

/** Auto starts on the server circuit and moves to WebAssembly on a later visit. */
async function autoCase(browser) {
  const seen = await openPage(browser, "/auto");
  const problems = [
    ...(await drawnProblems(seen.page, 1)),
    ...(await interactiveWaitProblems(seen.page)),
  ];
  const first = await seen.page.getByTestId("render-mode").textContent();
  problems.push(...(await interactiveProblems(seen.page, first ?? "")));
  const mode = await waitForAutoWebAssembly(seen.page, first);
  if (mode === "WebAssembly") {
    problems.push(
      ...(await drawnProblems(seen.page, 1)),
      ...(await interactiveProblems(seen.page, "WebAssembly")),
    );
  } else {
    problems.push(`Auto never moved to WebAssembly (last mode ${mode})`);
  }
  problems.push(...noiseOf(seen));
  report(`auto starts in ${first} and moves to ${mode}`, problems);
  await seen.context.close();
}

const chromiumBrowser = await chromium.launch();
try {
  await staticCase(chromiumBrowser);
  await navigationCase(chromiumBrowser);
  await optionsCase(chromiumBrowser);
  await optionsNavigationCase(chromiumBrowser);
  await interactiveCase(chromiumBrowser, "/server", "Server");
  await interactiveCase(chromiumBrowser, "/wasm", "WebAssembly");
  await autoCase(chromiumBrowser);
} finally {
  await chromiumBrowser.close();
}

if (failures.length > 0) {
  process.exit(1);
}
