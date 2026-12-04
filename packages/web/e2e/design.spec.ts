// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { DesignPage } from "./pages/DesignPage";
import type { MapPage } from "./pages/MapPage";
import {
  axeViolations,
  findLongMotion,
  findMissingFocusRings,
  inspectControls,
} from "./support/a11y";
import { collapseCredits, viewportDetails } from "./support/states";

test.use({ fastCredits: true });

/**
 * Waits until the example map has loaded and its credits, which show by
 * themselves at first, have collapsed, so a scan of the whole page sees the
 * page and not a loading bar or a popover passing over it.
 */
async function settleMap(mapPage: MapPage): Promise<void> {
  await mapPage.waitForMap();
  await collapseCredits(mapPage);
}

/*
 * The living style guide at /design. It exists only in development and e2e
 * builds; that a production build has no such route is proven by the build
 * itself (`npm run build` runs scripts/verifyNoTestSeam.mjs, which fails if
 * the page's marker is in the bundle) and by `src/server/designGuide.test.tsx`,
 * which asks a production app for the guide's pages. Serving a second,
 * production build on another port just to request /design would double the
 * suite's build time for the same proof.
 *
 * Titles tagged @a11y run under `npm run a11y`; the rest under `npm run e2e`.
 */

/** Records Content-Security-Policy violations on `window.__cspViolations`. */
async function recordCspViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { __cspViolations: violations });
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
}

function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
  );
}

/**
 * Everything that makes the page wider than the viewport: the document, the
 * page's own scroller, and any element whose box crosses either edge. The
 * nav links are exempt: they scroll sideways inside their own bar by design.
 */
function horizontalOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) {
      problems.push(`document ${root.scrollWidth} > ${root.clientWidth}`);
    }
    const scroller = document.querySelector(
      '[data-testid="design-guide"]',
    )?.parentElement;
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      problems.push(
        `scroller ${scroller.scrollWidth} > ${scroller.clientWidth}`,
      );
    }
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      if (element.closest("nav ul") && element.tagName !== "UL") {
        continue;
      }
      const box = element.getBoundingClientRect();
      // Empty boxes, and the 1px clipped boxes of visually hidden text (its
      // -1px margin puts them a pixel past the edge), take up no room.
      if (box.width <= 1 || box.height <= 1) {
        continue;
      }
      if (box.right > width + 0.5 || box.left < -0.5) {
        problems.push(
          `${element.tagName.toLowerCase()}.${element.className.toString().split(" ")[0]} spans ${Math.round(box.left)} to ${Math.round(box.right)} of ${width}`,
        );
      }
    }
    return problems;
  });
}

test.describe("design guide", () => {
  test("server-renders with no style attributes and the strict CSP", async ({
    request,
  }) => {
    const response = await request.get("/design");
    expect(response.status()).toBe(200);
    const policy = response.headers()["content-security-policy"];
    expect(policy).toContain("style-src 'self'");
    expect(policy).not.toContain("unsafe-inline");
    const html = await response.text();
    expect(html).toContain('lang="en-GB"');
    expect(html).toContain("MAPCAIRN_DESIGN_GUIDE_MARKER");
    expect(html).not.toMatch(/<[^>]*\sstyle=/);
  });

  test("loads with no console errors and no CSP violations", async ({
    page,
    consoleMessages,
  }) => {
    await recordCspViolations(page);
    const design = new DesignPage(page);
    await design.goto();
    await expect(page).toHaveTitle("Design system | MapCairn");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    await expect(design.heading).toHaveCount(1);
    await expect(design.heading).toHaveText("Design system");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(design.nav).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(design.mapSection.locator("mapcairn-map")).toHaveCount(1);
    expect(
      consoleMessages.filter((message) => message.startsWith("error:")),
    ).toEqual([]);
    expect(await cspViolations(page)).toEqual([]);
  });

  test("proves IBM Plex Sans is the font rendering", async ({ page }) => {
    const design = new DesignPage(page);
    await design.goto();
    await expect(design.fontGate).toHaveAttribute("data-font-loaded", "true");
    await expect(design.fontGate).toHaveText("IBM Plex Sans loaded");
  });

  test("the font gate fails when the font cannot download", async ({
    page,
  }) => {
    await page.route("**/*.woff2", (route) => route.abort());
    const design = new DesignPage(page);
    await design.goto();
    await expect(design.fontGate).toHaveAttribute("data-font-loaded", "false");
    await expect(design.fontGate).toContainText("IBM Plex Sans did not load");
  });

  test("the contrast table shows no failing pair", async ({ page }) => {
    const design = new DesignPage(page);
    await design.goto();
    const rows = design.contrastTable.locator("tbody tr");
    const count = await rows.count();
    expect(count).toBeGreaterThan(10);
    await expect(design.contrastTable).not.toContainText("Fail");
    await expect(design.contrastTable.getByText("Pass")).toHaveCount(count * 2);
  });

  test("never scrolls sideways at 320px wide", async ({ page, mapPage }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const design = new DesignPage(page);
    await design.goto();
    await settleMap(mapPage);
    expect(await horizontalOverflow(page)).toEqual([]);
  });

  test("the theme control sets and remembers the theme through the theme service", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const design = new DesignPage(page);
    await design.goto();
    await design.themeControl.getByText("Dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(design.themeControl).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(
      design.themeControl.getByRole("radio", { name: "Dark" }),
    ).toBeChecked();
  });

  test("a nav link brings its section into view below the sticky nav", async ({
    page,
  }) => {
    const design = new DesignPage(page);
    await design.goto();
    await design.nav.getByRole("link", { name: "Map element" }).click();
    const heading = page.getByRole("heading", {
      level: 2,
      name: "Map element",
    });
    await expect(heading).toBeInViewport();
    const navBox = await design.nav.boundingBox();
    const headingBox = await heading.boundingBox();
    expect(headingBox?.y ?? 0).toBeGreaterThanOrEqual(
      (navBox?.y ?? 0) + (navBox?.height ?? 0),
    );
  });

  test("the keyboard reaches the skip link, the theme control and then every nav link, in order", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "webkit",
      "WebKit leaves links out of the Tab order by default",
    );
    const design = new DesignPage(page);
    await design.goto();
    const links = await design.nav.getByRole("link").allTextContents();
    expect(links.length).toBeGreaterThan(10);
    // The radio group is one tab stop, which is the native roving of radios.
    const expected = ["Skip to content", "Theme", ...links];
    const reached: string[] = [];
    for (let press = 0; press < expected.length; press += 1) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.evaluate(() => {
          const focused = document.activeElement as HTMLElement | null;
          return (
            focused
              ?.closest('[role="radiogroup"]')
              ?.getAttribute("aria-label") ??
            focused?.textContent?.trim() ??
            ""
          );
        }),
      );
    }
    expect(reached).toEqual(expected);
  });

  test("the skip link is the first tab stop and moves focus to the content", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "webkit",
      "WebKit leaves links out of the Tab order by default",
    );
    const design = new DesignPage(page);
    await design.goto();
    await page.keyboard.press("Tab");
    await expect(design.skipLink).toBeFocused();
    await expect(design.skipLink).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(design.main).toBeFocused();
  });
});

test.describe("design guide accessibility @a11y", () => {
  test.use({ reducedMotion: "reduce" });
  // The guide renders every token and primitive, about 1,500 elements. One
  // load takes 2 to 3 s and one full axe scan of it 3 to 4 s, so each test
  // that scans the whole page with axe takes 8 to 12 s with two workers on
  // an idle machine, and has timed out at the 30 s default on a loaded one.
  // Narrowing the scan would leave parts of the page unchecked, so those
  // tests, and only those, call `test.slow()` for triple the time.

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
  ]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(
        `passes axe and the control checks in the ${colorScheme} theme at ${viewport.width}x${viewport.height} @a11y`,
        viewportDetails(viewport),
        async ({ page, mapPage }) => {
          test.slow();
          await page.setViewportSize(viewport);
          await page.emulateMedia({ colorScheme });
          const design = new DesignPage(page);
          await design.goto();
          await settleMap(mapPage);
          await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            colorScheme,
          );
          expect(await axeViolations(page)).toEqual([]);
          const controls = await inspectControls(page);
          expect(controls.unnamed).toEqual([]);
          expect(controls.positiveTabindex).toEqual([]);
          expect(controls.tooSmall).toEqual([]);
          expect(controls.under44).toEqual([]);
        },
      );
    }
  }

  test("every control shows a focus ring @a11y", async ({ page, mapPage }) => {
    const design = new DesignPage(page);
    await design.goto();
    await settleMap(mapPage);
    const result = await findMissingFocusRings(page, 160);
    expect(result.visited).toBeGreaterThan(15);
    expect(result.missing).toEqual([]);
  });

  test("reduced motion turns every transition and animation off @a11y", async ({
    page,
  }) => {
    const design = new DesignPage(page);
    await design.goto();
    expect(await findLongMotion(page)).toEqual([]);
  });

  test("forced colours keep the page readable and in bounds @a11y", async ({
    page,
    mapPage,
  }) => {
    test.slow();
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 320, height: 568 });
    const design = new DesignPage(page);
    await design.goto();
    await settleMap(mapPage);
    expect(await axeViolations(page)).toEqual([]);
    expect(await horizontalOverflow(page)).toEqual([]);
    const result = await findMissingFocusRings(page, 160);
    expect(result.missing).toEqual([]);
  });

  test("more contrast passes axe @a11y", async ({ page, mapPage }) => {
    test.slow();
    await page.emulateMedia({ contrast: "more" });
    const design = new DesignPage(page);
    await design.goto();
    await settleMap(mapPage);
    expect(await axeViolations(page)).toEqual([]);
  });
});
