// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  axeViolations,
  findLongMotion,
  findMissingFocusRings,
  inspectControls,
} from "../../web/e2e/support/a11y";
import { COMPONENT_NAMES } from "./fixture/componentNames";
import { FixturePage } from "./pages/FixturePage";

/**
 * How many controls the fixture holds that the Tab key reaches: the buttons,
 * the enabled switches and slider, and the segmented control as one stop.
 */
const FOCUSABLE_CONTROLS = 29;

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

  test("is served under the strict policy, which reports a style written as markup", async ({
    page,
    request,
  }) => {
    const response = await request.get("/");
    const policy = response.headers()["content-security-policy"];
    expect(policy).toContain("style-src 'self'");
    expect(policy).not.toContain("unsafe-inline");
    // Control for the check above: the recorder does see a violation. The
    // policy blocks a `style` attribute that arrives as markup, not a style
    // a script sets through the CSSOM, which the primitives use.
    await recordCspViolations(page);
    await new FixturePage(page).goto();
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div style="color: red">probe</div>',
      );
    });
    await expect
      .poll(() => cspViolations(page))
      .toEqual([expect.stringContaining("style-src")]);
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
      fixture.demo("EmptyState").getByRole("button", { name: "Try again" }),
    ).toBeVisible();
    const group = fixture.demo("ControlGroup");
    await expect(group.getByRole("group", { name: "Zoom" })).toBeVisible();
    await expect(
      group.getByRole("button", { name: "Show the centre" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      group.getByRole("button", { name: "Zoom in" }),
    ).not.toHaveAttribute("aria-pressed");
    const chips = fixture.demo("Chip");
    await expect(
      chips.getByRole("button", { name: "Streets" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      chips.getByRole("button", { name: "Satellite" }),
    ).toHaveAttribute("aria-pressed", "false");
    await expect(chips.getByText("Vector", { exact: true })).toBeVisible();
    await expect(chips.getByRole("button", { name: "Vector" })).toHaveCount(0);
    await expect(chips.locator("[aria-pressed]")).toHaveCount(2);
    await expect(fixture.demo("VisuallyHidden")).toContainText(
      "along the measured line",
    );
    const switches = fixture.demo("Switch").getByRole("switch");
    await expect(switches).toHaveCount(4);
    await expect(switches.nth(0)).not.toBeChecked();
    await expect(switches.nth(1)).toBeChecked();
    await expect(switches.nth(1)).toHaveAccessibleDescription(
      "Pinch and the plus and minus keys always work.",
    );
    await expect(switches.nth(2)).toBeDisabled();
    await expect(switches.nth(3)).toBeDisabled();
    await expect(switches.nth(3)).toBeChecked();
    const sliders = fixture.demo("Slider").getByRole("slider");
    await expect(sliders).toHaveCount(2);
    await expect(sliders.nth(0)).toHaveAttribute("aria-valuetext", "60%");
    await expect(sliders.nth(1)).toHaveAttribute("aria-valuetext", "40%");
    await expect(sliders.nth(1)).toBeDisabled();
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

  test("a message's dismiss button and action reach their handlers", async ({
    page,
  }) => {
    const fixture = new FixturePage(page);
    await fixture.goto();
    const messages = fixture.demo("StatusMessage");
    await expect(messages.getByText("Info, dismissed 0 times")).toBeVisible();
    await messages.getByRole("button", { name: "Dismiss" }).first().click();
    await expect(messages.getByText("Info, dismissed 1 times")).toBeVisible();
    await expect(messages.getByText("used 0 times")).toBeVisible();
    await messages.getByRole("button", { name: "Retry" }).click();
    await expect(messages.getByText("used 1 times")).toBeVisible();
    // The demo only counts, so every state stays on the page.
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
    await page.keyboard.press("Enter");
    await expect(option).not.toBeChecked();
    await page.keyboard.press("Enter");
    await expect(option).toBeChecked();

    const slider = page.getByRole("slider", { name: "Overlay opacity" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("65");
    await expect(slider).toHaveAttribute("aria-valuetext", "65%");
    await page.keyboard.press("ArrowDown");
    await expect(slider).toHaveValue("60");
    await page.keyboard.press("Home");
    await expect(slider).toHaveValue("0");
    await page.keyboard.press("End");
    await expect(slider).toHaveValue("100");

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

  test("a switch is a checkbox and a slider a range input, each named by its label", async ({
    page,
  }) => {
    await new FixturePage(page).goto();
    const option = page.getByRole("switch", { name: "Example option" });
    await expect(option).toHaveAttribute("type", "checkbox");
    await expect(option).toHaveAttribute("data-state", "unchecked");
    await option.click();
    await expect(option).toHaveAttribute("data-state", "checked");
    // Clicking the text toggles it too, because the label is a real one.
    await page.getByText("Example option", { exact: true }).click();
    await expect(option).not.toBeChecked();

    const slider = page.getByRole("slider", { name: "Overlay opacity" });
    await expect(slider).toHaveAttribute("type", "range");
    await expect(slider).toHaveValue("60");
  });

  test("a slider pages with Page Up and Page Down, by more than a step", async ({
    page,
  }) => {
    await new FixturePage(page).goto();
    const slider = page.getByRole("slider", { name: "Overlay opacity" });
    await slider.focus();
    // The browser's own paging, a tenth of the range in Chromium: two steps of
    // five from 60.
    await page.keyboard.press("PageUp");
    await expect(slider).toHaveValue("70");
    await page.keyboard.press("PageDown");
    await expect(slider).toHaveValue("60");
  });

  test("a slider follows a right-to-left page", async ({ page }) => {
    await new FixturePage(page).goto();
    const slider = page.getByRole("slider", { name: "Overlay opacity" });
    // The engine does not report the styles of a range input's own track, so
    // the stylesheet is read: the track fills from the left, and from the right
    // under a right-to-left page.
    const fillDirections = () =>
      page.evaluate(() => {
        const directions: Record<string, string | undefined> = {};
        const rules = [...document.styleSheets].flatMap((sheet) => [
          ...sheet.cssRules,
        ]);
        for (const rule of rules) {
          if (
            !(rule instanceof CSSStyleRule) ||
            !rule.selectorText.endsWith("::-webkit-slider-runnable-track")
          ) {
            continue;
          }
          const key = rule.selectorText.includes('[dir="rtl"]') ? "rtl" : "ltr";
          directions[key] = /to (left|right)/.exec(
            rule.style.backgroundImage,
          )?.[1];
        }
        return directions;
      });
    expect(await fillDirections()).toEqual({ ltr: "right", rtl: "left" });
    await page.evaluate(() =>
      document.documentElement.setAttribute("dir", "rtl"),
    );
    await expect(slider.locator("xpath=ancestor::*[@dir][1]")).toHaveAttribute(
      "dir",
      "rtl",
    );
    // The range starts from the right, so the left arrow raises the value.
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(slider).toHaveValue("65");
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
    // A demo that loses a control, or a control that leaves the Tab order,
    // changes this count: update it with the fixture.
    expect(stops.length).toBe(FOCUSABLE_CONTROLS);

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
          // The scan is of the theme asked for, not of the default.
          expect(
            await page.evaluate(
              () => getComputedStyle(document.documentElement).colorScheme,
            ),
          ).toBe(colorScheme);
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
    // The skip link and every control the keyboard reaches.
    expect(result.visited).toBe(FOCUSABLE_CONTROLS + 1);
    expect(result.missing).toEqual([]);
  });

  test("reduced motion turns every transition and animation off @a11y", async ({
    page,
  }) => {
    await new FixturePage(page).goto();
    expect(await findLongMotion(page)).toEqual([]);
  });

  test.describe("without the preference", () => {
    test.use({ reducedMotion: "no-preference" });

    // The check above passes on a page with no motion at all, so this proves
    // it can see motion: the same page, with the preference off, has some.
    test("the motion check finds the primitives' transitions @a11y", async ({
      page,
    }) => {
      await new FixturePage(page).goto();
      expect(await findLongMotion(page)).not.toEqual([]);
    });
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

  test("forced colours keep a switch's state apart by more than colour @a11y", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await new FixturePage(page).goto();
    const track = (name: string) =>
      page
        .getByRole("switch", { name })
        .locator("xpath=following-sibling::span");
    const fill = (locator: Locator) =>
      locator.evaluate((element) => getComputedStyle(element).backgroundColor);
    const off = track("Example option");
    const on = track("Show zoom buttons");
    // The state is told by more than colour: the checked track fills in a
    // colour of its own and its thumb carries a tick the unchecked one lacks.
    expect(await fill(on)).not.toBe(await fill(off));
    await expect(on.locator("svg")).toHaveCount(1);
    await expect(off.locator("svg")).toHaveCount(0);
  });

  test("more contrast passes axe @a11y", async ({ page }) => {
    await page.emulateMedia({ contrast: "more" });
    await new FixturePage(page).goto();
    expect(await axeViolations(page)).toEqual([]);
  });
});
