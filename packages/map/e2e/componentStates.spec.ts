// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, type Page, test } from "@playwright/test";
import {
  axeViolations,
  findLongMotion,
  findMissingFocusRings,
  inspectControls,
} from "../../web/e2e/support/a11y";
import { COMPONENT_NAMES } from "./fixture/componentNames";
import { FixturePage } from "./pages/FixturePage";

/**
 * Tags a test at a desktop-sized viewport. The phone project of the host's
 * `playwright.config.ts` leaves these out (`DESKTOP_VIEWPORT_TAG` in
 * `packages/web/e2e/support/states.ts`): a phone emulated at 1280 pixels
 * wide is not a device anyone has, and the desktop project covers the size.
 */
function viewportDetails(viewport: { readonly width: number }): {
  readonly tag: string[];
} {
  return { tag: viewport.width >= 1280 ? ["@desktop-viewport"] : [] };
}

/*
 * The component-states fixture (e2e/fixture): every primitive of the map
 * interface in every state, served as a production build under a strict
 * policy. It holds the checks the reference site's design guide used to hold
 * for the primitives: keyboard reach, focus rings, forced colours and every
 * state.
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
 * Everything that makes the page wider than the viewport: the document, and
 * any element whose box crosses either edge.
 */
function horizontalOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) {
      problems.push(`document ${root.scrollWidth} > ${root.clientWidth}`);
    }
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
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

test.describe("component states fixture", () => {
  test("loads with no console errors and no CSP violations", async ({
    page,
  }) => {
    const messages: string[] = [];
    page.on("console", (message) => {
      messages.push(`${message.type()}: ${message.text()}`);
    });
    await recordCspViolations(page);
    const fixture = new FixturePage(page);
    await fixture.goto();
    await expect(page).toHaveTitle("Component states | MapCairn test fixture");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    await expect(fixture.heading).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    expect(messages.filter((message) => message.startsWith("error:"))).toEqual(
      [],
    );
    expect(await cspViolations(page)).toEqual([]);
  });

  test("answers with the strict policy and no inline styles", async ({
    request,
  }) => {
    const response = await request.get("/");
    const policy = response.headers()["content-security-policy"];
    expect(policy).toContain("style-src 'self'");
    expect(policy).not.toContain("unsafe-inline");
    expect(await response.text()).not.toMatch(/<[^>]*\sstyle=/);
  });

  test("applies the token stylesheet in both themes", async ({ page }) => {
    const fixture = new FixturePage(page);
    const background = async (colorScheme: "light" | "dark") => {
      await page.emulateMedia({ colorScheme });
      await fixture.goto();
      return page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      );
    };
    const light = await background("light");
    const dark = await background("dark");
    expect(light).not.toBe(dark);
    expect(light).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("shows every primitive under its own heading", async ({ page }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    for (const name of COMPONENT_NAMES) {
      await expect(
        fixture.demo(name).getByRole("heading", { level: 3, name }),
      ).toBeVisible();
    }
  });

  test("shows each state the way its contract says", async ({ page }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    const buttons = fixture.demo("IconButton");
    await expect(
      buttons.getByRole("button", { name: "Measure" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      buttons.getByRole("button", { name: "Map credits" }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      buttons.getByRole("button", { name: "Locate me" }),
    ).toHaveAttribute("aria-busy", "true");
    await expect(
      buttons.getByRole("button", { name: "Undo last point" }),
    ).toHaveAttribute("aria-disabled", "true");
    const text = fixture.demo("Button");
    await expect(
      text.getByRole("button", { name: "Searching" }),
    ).toHaveAttribute("aria-busy", "true");
    await expect(
      text.getByRole("button", { name: "Delete pin" }),
    ).toHaveAttribute("aria-disabled", "true");
    const messages = fixture.demo("StatusMessage");
    await expect(messages.getByRole("alert")).toHaveText(
      /Search is not responding/,
    );
    await expect(messages.getByRole("status")).toHaveCount(2);
    await expect(
      fixture.demo("EmptyState").getByRole("heading", { level: 4 }),
    ).toHaveText("No places found");
    await expect(
      fixture.demo("ControlGroup").getByRole("group", { name: "Zoom" }),
    ).toBeVisible();
    await expect(fixture.demo("VisuallyHidden")).toContainText(
      "along the measured line",
    );
    const switches = fixture.demo("Switch").getByRole("switch");
    await expect(switches).toHaveCount(4);
    await expect(switches.nth(0)).not.toBeChecked();
    await expect(switches.nth(1)).toBeChecked();
    await expect(switches.nth(2)).toBeDisabled();
    await expect(switches.nth(3)).toBeDisabled();
    await expect(switches.nth(3)).toBeChecked();
    await expect(fixture.demo("Slider").getByRole("slider")).toHaveCount(2);
    await expect(
      fixture.demo("Slider").getByRole("slider").nth(1),
    ).toBeDisabled();
    const disabledGroup = page.getByRole("radiogroup", {
      name: "Distance units",
    });
    await expect(
      disabledGroup.getByRole("radio", { name: "Kilometres" }),
    ).toBeChecked();
    await expect(disabledGroup.getByRole("radio").first()).toBeDisabled();
  });

  test("the controls that hold state change state", async ({ page }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    const chip = page.getByRole("button", { name: "Satellite" });
    await expect(chip).toHaveAttribute("aria-pressed", "false");
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    const toggle = page.getByRole("button", { name: "Measure" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    const positron = page.getByRole("button", { name: /Positron/ });
    const liberty = page.getByRole("button", { name: /Liberty/ });
    await expect(positron).toHaveAttribute("aria-current", "true");
    await liberty.click();
    await expect(liberty).toHaveAttribute("aria-current", "true");
    await expect(positron).not.toHaveAttribute("aria-current");
  });

  test("keeps the demo messages on the page when dismissed", async ({
    page,
  }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    const messages = fixture.demo("StatusMessage");
    for (const dismiss of await messages
      .getByRole("button", { name: "Dismiss" })
      .all()) {
      await dismiss.click();
    }
    await expect(messages.getByRole("alert")).toHaveText(
      /Search is not responding/,
    );
    await expect(messages.getByRole("status")).toHaveCount(2);
  });

  test("the keyboard operates a switch, a slider and a segmented control", async ({
    page,
  }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    const option = page.getByRole("switch", { name: "Example option" });
    await option.focus();
    await page.keyboard.press("Space");
    await expect(option).toBeChecked();

    const slider = page.getByRole("slider", { name: "Overlay opacity" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "65");
    await page.keyboard.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await page.keyboard.press("End");
    await expect(slider).toHaveAttribute("aria-valuenow", "100");

    const metric = fixture.unitsControl.getByRole("radio", { name: "Metric" });
    const imperial = fixture.unitsControl.getByRole("radio", {
      name: "Imperial",
    });
    await metric.focus();
    await page.keyboard.press("ArrowRight");
    await expect(imperial).toBeFocused();
    // Arrow keys move; Space chooses.
    await expect(metric).toBeChecked();
    await page.keyboard.press("Space");
    await expect(imperial).toBeChecked();
  });

  test("never scrolls sideways at 320px wide", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await new FixturePage(page).goto();
    expect(await horizontalOverflow(page)).toEqual([]);
  });

  test("the keyboard reaches every interactive demo", async ({ page }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    // Natively disabled controls (the disabled switch, slider and segmented
    // control) are out of the Tab order by design, so they are left
    // out; aria-disabled buttons stay focusable and are included. A segmented
    // control is one tab stop, which is its roving tabindex.
    const stops = await page.evaluate(() => {
      const main = document.querySelector('[data-testid="component-states"]');
      const controls = [
        ...(main?.querySelectorAll<HTMLElement>(
          "a[href], button, input, select, textarea, [tabindex]",
        ) ?? []),
      ].filter(
        (element) =>
          element.tabIndex >= 0 &&
          !(element as HTMLButtonElement).disabled &&
          element.checkVisibility(),
      );
      return controls.map((element, index) => {
        element.dataset.e2eStop = String(index);
        return `${index} ${element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 30)}`;
      });
    });
    expect(stops.length).toBeGreaterThan(25);

    // A segmented control's group is a tab stop that hands focus straight to
    // its checked item, so focus inside a stop counts as reaching it.
    const reached = new Set<string>();
    for (let press = 0; press < stops.length + 40; press += 1) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const found: string[] = [];
        for (
          let node = document.activeElement as HTMLElement | null;
          node;
          node = node.parentElement
        ) {
          if (node.dataset.e2eStop !== undefined) {
            found.push(node.dataset.e2eStop);
          }
        }
        return found;
      });
      for (const stop of focused) {
        reached.add(stop);
      }
      if (reached.size === stops.length) {
        break;
      }
    }
    expect(
      stops.filter((stop) => !reached.has(stop.split(" ")[0] ?? "")),
    ).toEqual([]);
  });

  test("the skip link is the first tab stop and moves focus to the content", async ({
    page,
  }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    await page.keyboard.press("Tab");
    await expect(fixture.skipLink).toBeFocused();
    await expect(fixture.skipLink).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(fixture.main).toBeFocused();
  });
});

test.describe("component states fixture accessibility @a11y", () => {
  test.use({ reducedMotion: "reduce" });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
  ]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(
        `passes axe and the control checks in the ${colorScheme} theme at ${viewport.width}x${viewport.height} @a11y`,
        viewportDetails(viewport),
        async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.emulateMedia({ colorScheme });
          await new FixturePage(page).goto();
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

  test("every control shows a focus ring @a11y", async ({ page }) => {
    await new FixturePage(page).goto();
    const result = await findMissingFocusRings(page, 160);
    expect(result.visited).toBeGreaterThan(25);
    expect(result.missing).toEqual([]);
  });

  test("reduced motion turns every transition and animation off @a11y", async ({
    page,
  }) => {
    await new FixturePage(page).goto();
    expect(await findLongMotion(page)).toEqual([]);
  });

  test("forced colours keep the page readable and in bounds @a11y", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 320, height: 568 });
    await new FixturePage(page).goto();
    expect(await axeViolations(page)).toEqual([]);
    expect(await horizontalOverflow(page)).toEqual([]);
    const result = await findMissingFocusRings(page, 160);
    expect(result.missing).toEqual([]);
  });

  test("more contrast passes axe @a11y", async ({ page }) => {
    await page.emulateMedia({ contrast: "more" });
    await new FixturePage(page).goto();
    expect(await axeViolations(page)).toEqual([]);
  });
});
