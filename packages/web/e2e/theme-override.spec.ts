// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import AxeBuilder from "@axe-core/playwright";
import { compositeOver, contrastRatio } from "@mapcairn/theme";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { DesignPage } from "./pages/DesignPage";
import { AXE_TAGS } from "./support/a11y";
import { collapseCredits } from "./support/states";

/*
 * A host theme made by `createThemeStylesheet`, served from the app's own
 * origin and linked into the living style guide at /design under the strict
 * policy. The stylesheets come from `/design/host-theme/:name`
 * (`src/routes/design.host-theme.ts`), a route in development and e2e builds
 * that calls the generator in the app's own build, as a host's route or build
 * step would: the generated names match the page's own stylesheet only when
 * both come from one build.
 *
 * The scopes wrap the guide's "Host themes" probes (`HostThemeSection`), which
 * read the accent, the tint, the surface, the text, the font family and the
 * corners from the tokens, and its real map element (a control's focus ring
 * and the credits popover, which sits inside the element). The mechanism (a
 * scope selector, `data-theme` on the root element and the guarded rules) is
 * the same for a themed map as for a probe, and the probes read the tokens the
 * element reads.
 *
 * Playwright cannot emulate `prefers-reduced-transparency` or a browser
 * without `backdrop-filter`, so the opaque surfaces are covered by the
 * generator's unit tests. There is no Firefox project, so Chromium and
 * WebKit are the engines whose parsing of the media queries is proved here.
 */

/** The colours `src/designGuide/hostThemes.ts` gives each scope. */
const GREEN = {
  name: "green",
  testId: "probe-green",
  scope: ".host-green",
  light: { accent: "#0b5c3a" },
  dark: { accent: "#7fd9aa" },
};
const BROWN = {
  name: "brown",
  testId: "probe-brown",
  scope: "#host-brown",
  light: { accent: "#7a3b00", tint: "#fbe6d2" },
  dark: { accent: "#f5b97f", tint: "#3a2412" },
};
/** Changes the surface, text, font family and corners, what the probe's panel reads. */
const SAGE = {
  name: "sage",
  testId: "probe-sage",
  scope: ".host-sage",
  light: { surface: "#e3f1eb", text: "#0a2a1e" },
  dark: { surface: "#0a1c14", text: "#e4f4ec" },
};
const THEMES = [GREEN, BROWN, SAGE];

// Transitions are off so a computed colour is read at its end value.
test.use({ reducedMotion: "reduce" });

/** The `rgb()` a hex colour computes to. */
function rgb(hex: string): string {
  const channel = (index: number): number =>
    Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

const sheetUrl = (name: string): string => `/design/host-theme/${name}`;

/** Starts recording the policy violations the page reports, from before it loads. */
async function recordViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const recorded: string[] = [];
    Object.assign(window, { __cspViolations: recorded });
    document.addEventListener("securitypolicyviolation", (event) => {
      recorded.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
}

function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
  );
}

/** Loads the style guide with no host theme on it. */
async function openGuide(page: Page): Promise<DesignPage> {
  const design = new DesignPage(page);
  await design.goto();
  return design;
}

/** Puts each scope on its own demo and links its stylesheet, as a host would. */
async function applyThemes(page: Page): Promise<void> {
  for (const { name, scope, testId } of THEMES) {
    await page.getByTestId(testId).evaluate((element, selector) => {
      if (selector.startsWith("#")) {
        element.id = selector.slice(1);
      } else {
        element.classList.add(selector.slice(1));
      }
    }, scope);
    await page.addStyleTag({ url: sheetUrl(name) });
  }
}

/** A part of a probe: its accent fill, its tint and edge, or its panel. */
const part = (
  page: Page,
  testId: string,
  name: "accent" | "tint" | "panel",
): Locator => page.getByTestId(testId).locator(`[data-probe="${name}"]`);

/** The accent fill of the green probe. */
const primaryButton = (page: Page): Locator =>
  part(page, GREEN.testId, "accent");

/** The tint of the brown probe: its tint is the accent tint and its edge the accent. */
const selectedChip = (page: Page): Locator => part(page, BROWN.testId, "tint");

/** The tint of the plain probe, outside every scope. */
const unthemedRow = (page: Page): Locator => part(page, "probe-plain", "tint");

const background = (locator: Locator): Promise<string> =>
  locator.evaluate((element) => getComputedStyle(element).backgroundColor);

const edge = (locator: Locator): Promise<string> =>
  locator.evaluate((element) => getComputedStyle(element).borderTopColor);

/** The sage probe's panel. */
const panel = (page: Page): Locator => part(page, SAGE.testId, "panel");

const textColour = (locator: Locator): Promise<string> =>
  locator.evaluate((element) => getComputedStyle(element).color);

/** The panel's text colour and surface, as the browser computes them. */
interface PanelColours {
  text: string;
  surface: string;
}

/** Reads both colours of a panel in one step. */
function panelColours(locator: Locator): Promise<PanelColours> {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return { text: style.color, surface: style.backgroundColor };
  });
}

/** The red, green and blue of a computed `rgb()`, `rgba()` or `color(srgb ...)`. */
function channelsOf(computed: string): number[] {
  const numbers = computed.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
  const scale = computed.startsWith("color(") ? 255 : 1;
  return numbers.slice(0, 3).map((value) => value * scale);
}

/** Expects a computed colour to be a hex colour, give or take one step per channel. */
function expectColour(computed: string, hex: string): void {
  const actual = channelsOf(computed);
  const wanted = channelsOf(rgb(hex));
  expect(actual, `${computed} is not ${hex}`).toHaveLength(3);
  for (const [index, channel] of wanted.entries()) {
    expect(
      Math.abs((actual[index] ?? Number.NaN) - channel),
    ).toBeLessThanOrEqual(1);
  }
}

test.describe("a generated host theme", () => {
  test("applies to its own scope in each theme, from a same-origin file under the strict policy", async ({
    page,
  }) => {
    await recordViolations(page);
    await page.emulateMedia({ colorScheme: "light" });
    const design = await openGuide(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const unthemed = await background(unthemedRow(page));
    await applyThemes(page);

    expect(await background(primaryButton(page))).toBe(rgb(GREEN.light.accent));
    expect(await edge(selectedChip(page))).toBe(rgb(BROWN.light.accent));
    expect(await background(selectedChip(page))).toBe(rgb(BROWN.light.tint));
    expect(await background(unthemedRow(page))).toBe(unthemed);

    await design.themeControl.getByText("Dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await background(primaryButton(page))).toBe(rgb(GREEN.dark.accent));
    expect(await edge(selectedChip(page))).toBe(rgb(BROWN.dark.accent));
    expect(await background(selectedChip(page))).toBe(rgb(BROWN.dark.tint));

    expect(await cspViolations(page)).toEqual([]);
  });

  test("gives a panel the surface and text of its scope in each theme", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const design = await openGuide(page);
    await applyThemes(page);

    const light = await panelColours(panel(page));
    expectColour(light.text, SAGE.light.text);
    expectColour(light.surface, SAGE.light.surface);

    await design.themeControl.getByText("Dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const dark = await panelColours(panel(page));
    expectColour(dark.text, SAGE.dark.text);
    expectColour(dark.surface, SAGE.dark.surface);
  });

  test("gives a panel the font family and corners of its scope", async ({
    page,
  }) => {
    await openGuide(page);
    await applyThemes(page);

    const { family, radius } = await panel(page).evaluate((element) => ({
      family: getComputedStyle(element).fontFamily,
      radius: getComputedStyle(element).borderTopLeftRadius,
    }));
    expect(family).toMatch(/^"?Sage Test"?,/);
    expect(radius).toBe("2px");
  });

  test("leaves a panel with no scope in the default colours", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openGuide(page);
    await applyThemes(page);
    await page.getByTestId(SAGE.testId).evaluate((element) => {
      element.classList.remove("host-sage");
    });

    // The plain probe reads the same text token as the panel does.
    const sdkText = await textColour(part(page, "probe-plain", "panel"));
    expect(sdkText).not.toBe(rgb(SAGE.light.text));
    expect((await panelColours(panel(page))).text).toBe(sdkText);
  });

  test("follows the system theme when the page has no data-theme attribute", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openGuide(page);
    await applyThemes(page);
    await page.evaluate(() =>
      document.documentElement.removeAttribute("data-theme"),
    );
    expect(await background(primaryButton(page))).toBe(rgb(GREEN.dark.accent));
    expect(await background(selectedChip(page))).toBe(rgb(BROWN.dark.tint));

    await page.emulateMedia({ colorScheme: "light" });
    expect(await background(primaryButton(page))).toBe(rgb(GREEN.light.accent));
    expect(await background(selectedChip(page))).toBe(rgb(BROWN.light.tint));
  });

  for (const emulation of [
    { name: "high contrast", media: { contrast: "more" } },
    { name: "forced colours", media: { forcedColors: "active" } },
  ] as const) {
    test(`keeps the default values under ${emulation.name}`, async ({
      page,
      browserName,
    }) => {
      test.skip(
        browserName === "firefox" && emulation.name === "high contrast",
        "Firefox keeps the more-contrast values after the emulation is reset.",
      );
      await page.emulateMedia({ colorScheme: "light", ...emulation.media });
      await openGuide(page);
      const sdkButton = await background(primaryButton(page));
      const sdkChip = await background(selectedChip(page));
      await applyThemes(page);

      expect(await background(primaryButton(page))).toBe(sdkButton);
      expect(await background(selectedChip(page))).toBe(sdkChip);
      expect(await background(primaryButton(page))).not.toBe(
        rgb(GREEN.light.accent),
      );

      await page.emulateMedia({
        colorScheme: "light",
        contrast: null,
        forcedColors: null,
      });
      expect(await background(primaryButton(page))).toBe(
        rgb(GREEN.light.accent),
      );
    });
  }

  test("is written in media queries this browser parses", async ({ page }) => {
    await page.goto("/design");
    const queries: string[] = [];
    for (const { name } of THEMES) {
      const css = await (await page.request.get(sheetUrl(name))).text();
      queries.push(
        ...[...css.matchAll(/^@media (.+) \{$/gm)].flatMap(
          (match) => match[1] ?? [],
        ),
      );
    }
    expect(queries.length).toBeGreaterThan(0);

    const unparsed = await page.evaluate(
      (list) =>
        list.filter((query) => window.matchMedia(query).media === "not all"),
      queries,
    );
    expect(unparsed).toEqual([]);
  });
});

test.describe("a generated host theme accessibility @a11y", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`passes axe inside both scopes in the ${colorScheme} theme @a11y`, async ({
      page,
    }) => {
      test.slow();
      await page.emulateMedia({ colorScheme });
      await openGuide(page);
      await applyThemes(page);
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme",
        colorScheme,
      );

      const scan = new AxeBuilder({ page }).withTags(AXE_TAGS);
      for (const { testId } of THEMES) {
        scan.include(`[data-testid="${testId}"]`);
      }
      const results = await scan.analyze();

      expect(
        results.violations.flatMap((violation) =>
          violation.nodes.map(
            (node) => `${violation.id}: ${node.target.join(" ")}`,
          ),
        ),
      ).toEqual([]);
      expect(results.passes.length).toBeGreaterThan(0);
    });
  }

  for (const colorScheme of ["light", "dark"] as const) {
    // Axe does not measure text on a translucent surface, so the ratio is
    // worked out here, over the two backdrops that bound it.
    test(`keeps a panel in a scoped theme at 4.5:1 over any backdrop in the ${colorScheme} theme @a11y`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openGuide(page);
      await applyThemes(page);

      const { text, surface } = await panelColours(panel(page));
      // The default colours also pass, so first prove the panel is themed.
      expectColour(text, SAGE[colorScheme].text);
      expectColour(surface, SAGE[colorScheme].surface);
      for (const backdrop of ["#ffffff", "#000000"]) {
        const flattened = compositeOver(surface, backdrop);
        expect(contrastRatio(text, flattened)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

/** The theme the map element is scoped to in the cases below: one accent, with the focus ring derived. */
const FOREST = { name: "forest", scope: "host-forest" };

/** The box around the guide's real map element, which takes a scope as a host's wrapper would. */
const MAP_BOX = "map-box";

/** Scopes the guide's map element to a host theme and links the theme's stylesheet. */
async function scopeMap(
  page: Page,
  theme: { name: string; scope: string },
): Promise<void> {
  await page.getByTestId(MAP_BOX).evaluate((element, name) => {
    element.classList.add(name);
  }, theme.scope);
  await page.addStyleTag({ url: sheetUrl(theme.name) });
}

test.describe("a generated host theme on the map element", () => {
  test.use({ fastCredits: true });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`reaches the focus ring of a control inside the element in the ${colorScheme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openGuide(page);
      await mapPage.waitForMap();
      // The search pill draws the ring on its own box when its input has
      // focus, and it is there on a touch screen too, which has no zoom buttons.
      const pill = mapPage.searchInput.locator("xpath=..");
      const ring = async (): Promise<string> => {
        await mapPage.searchInput.focus();
        return pill.evaluate((element) => {
          const style = getComputedStyle(element);
          return style.outlineStyle === "none" ? "none" : style.outlineColor;
        });
      };
      const sdk = await ring();
      expect(sdk).not.toBe("none");

      await scopeMap(page, FOREST);
      const scoped = await ring();

      expect(scoped).not.toBe(sdk);
      const [red = 0, green = 0, blue = 0] = channelsOf(scoped);
      expect(green).toBeGreaterThan(red);
      expect(green).toBeGreaterThan(blue);
    });
  }

  test("reaches the credits popover inside the element, with the surface and text of its scope", async ({
    page,
    mapPage,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openGuide(page);
    await mapPage.waitForMap();
    await collapseCredits(mapPage);
    await mapPage.creditsButton.click();
    await expect(mapPage.creditsRegion).toBeVisible();
    const sdk = await panelColours(mapPage.creditsRegion);
    await mapPage.creditsButton.click();
    await expect(mapPage.creditsRegion).toBeHidden();

    await scopeMap(page, { name: SAGE.name, scope: "host-sage" });
    await mapPage.creditsButton.click();
    await expect(mapPage.creditsRegion).toBeVisible();
    const scoped = await panelColours(mapPage.creditsRegion);

    expect(scoped.surface).not.toBe(sdk.surface);
    expectColour(scoped.text, SAGE.light.text);
    expect(sdk.text).not.toBe(scoped.text);
  });
});
