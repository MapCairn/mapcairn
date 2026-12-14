// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { mockLayerProviders } from "./support/layers";
import { collapseCredits, waitForStableLayout } from "./support/states";
import { SLOW_MAP_NAVIGATION_TIMEOUT_MS } from "./support/timers";

/** Two layers on that have a key, in different groups. */
const TWO_KEYED = "#layers=earthquakes,fire-alerts";

/** Six layers on that have a key, bottom first as the link orders them, enough to need the panel's own scroll on a screen 900 tall. */
const SIX_KEYED =
  "#layers=earthquakes,volcano-alerts,fire-alerts,drought-alerts,flood-alerts,cyclones";

/** The least height the key shows at: its chip, a 44 px target in the 1 px border of its panel, rounded up to the 48 px control size. */
const MAP_KEY_FLOOR_PX = 48;

/** Slack, in px, between half the map above a toolbar and the key's height: the gap above the row and the panel's border. */
const SHARE_SLACK_PX = 24;

/** The gap between the key and the row it rests above, and a pixel for fractions. */
const CHROME_GAP_PX = 12;
const PIXEL_SLACK = 2;

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;
const PHONE_ON_ITS_SIDE = { width: 844, height: 390 } as const;
const TABLET = { width: 768, height: 1024 } as const;

test.use({ reducedMotion: "reduce", fastCredits: true });

/**
 * Opens the app and lets the credits' first showing end. The key steps aside
 * while the credits are open, so it is not there to read until they close.
 */
async function openApp(
  mapPage: MapPage,
  hash = "",
  navigationTimeoutMs?: number,
): Promise<void> {
  await mapPage.goto(hash, {
    navigationTimeoutMs,
  });
  await collapseCredits(mapPage);
}

test.describe("the map key", () => {
  test("shows a block for each layer that is on and has a key, without opening Layers", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage, TWO_KEYED);

    await expect(mapPage.mapKey).toBeVisible();
    await expect(
      mapPage.mapKey.getByRole("heading", { name: "Map key", level: 2 }),
    ).toBeVisible();
    await expect(mapPage.mapKey.getByRole("heading", { level: 3 })).toHaveText([
      "Fire alerts",
      "Earthquakes",
    ]);
    await expect(
      mapPage.mapKey.getByRole("list", { name: "Earthquakes key" }),
    ).toContainText("Below 2.5");
    await expect(
      mapPage.mapKey.getByRole("list", { name: "Fire alerts key" }),
    ).toContainText("Orange alert");
    await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
  });

  test("names the rainfall colour scale in words, with no swatch", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage, "#layers=rainfall");

    const list = mapPage.mapKey.getByRole("list", { name: "Rainfall key" });
    await expect(list.getByRole("listitem")).toHaveCount(6);
    await expect(list).toContainText("up to about 1 mm per hour: green");
    await expect(list).toContainText("up to 53: dark red");
    await expect(list.locator("svg")).toHaveCount(0);
    const firstRow = await list.getByRole("listitem").first().boundingBox();
    const firstWords = await list
      .getByRole("listitem")
      .first()
      .locator("span")
      .boundingBox();
    expect(firstWords?.width).toBeGreaterThan((firstRow?.width ?? 0) * 0.9);
  });

  test("is drawn by an element that adds no box, so its panel is laid out as a child of the map-key slot", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage, TWO_KEYED);

    await expect(mapPage.mapKey).toBeVisible();
    const host = mapPage.mapKey.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-map-key-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome",
      "map-key",
    );
  });

  test("shows no key when no layer that is on has one", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage);
    await expect(mapPage.mapKey).toHaveCount(0);

    await openApp(mapPage, "#layers=imagery");
    await expect(mapPage.mapKey).toHaveCount(0);
  });

  test("follows the Layers section: a layer turned on adds its block once the panel closes, and the section keeps its own key", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage);
    await mapPage.openMapOptions();

    await page
      .getByTestId("layer-earthquakes")
      .getByRole("switch", { name: /Earthquakes/ })
      .click();

    // The panel is open, so the map key gives way to it and the layer's own key stays.
    await expect(page.getByTestId("map-key-earthquakes")).toBeHidden();
    await mapPage.openLayerDetails("earthquakes");
    await expect(page.getByTestId("layer-legend-earthquakes")).toBeVisible();
    await mapPage.sheetClose.click();
    await expect(page.getByTestId("map-key-earthquakes")).toBeVisible();

    await mapPage.openMapOptions();
    await page
      .getByTestId("layer-earthquakes")
      .getByRole("switch", { name: /Earthquakes/ })
      .click();
    await expect(mapPage.mapKey).toHaveCount(0);
  });

  test("minimises to a chip with the count and comes back, keeping focus on the one button", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage, TWO_KEYED);
    await expect(mapPage.mapKeyToggle).toHaveAttribute("aria-expanded", "true");

    await mapPage.mapKeyToggle.focus();
    await page.keyboard.press("Enter");

    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(mapPage.mapKeyToggle).toHaveAccessibleName("Key, 2 layers");
    await expect(mapPage.mapKeyToggle).toContainText("Key, 2 layers");
    await expect(mapPage.mapKeyToggle).toBeFocused();
    await expect(page.getByTestId("map-key-earthquakes")).toHaveCount(0);
    await expect(
      mapPage.mapKey.getByRole("heading", { name: "Map key", level: 2 }),
    ).toBeAttached();

    await page.keyboard.press("Space");

    await expect(mapPage.mapKeyToggle).toHaveAttribute("aria-expanded", "true");
    await expect(mapPage.mapKeyToggle).toBeFocused();
    await expect(page.getByTestId("map-key-earthquakes")).toBeVisible();
  });

  const starts = [
    [DESKTOP, "true"],
    [TABLET, "true"],
    [PHONE, "false"],
    [PHONE_ON_ITS_SIDE, "false"],
  ] as const;
  for (const [viewport, expanded] of starts) {
    test(`the key starts ${expanded === "true" ? "open" : "minimised"} at ${viewport.width}x${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      // Each case starts a full map so it proves the initial state rather than
      // a state carried across a resize. Busy-machine runs of this map load
      // were the case's observed bottleneck, so the navigation keeps a
      // documented allowance here and nowhere else in the file.
      await mockLayerProviders(page);
      await page.setViewportSize(viewport);
      await openApp(mapPage, TWO_KEYED, SLOW_MAP_NAVIGATION_TIMEOUT_MS);
      await expect(
        mapPage.mapKeyToggle,
        `${viewport.width}x${viewport.height}`,
      ).toHaveAttribute("aria-expanded", expanded);
      await expect(mapPage.mapKeyToggle).toHaveAccessibleName("Key, 2 layers");
    });
  }

  test("keeps the state it started with when the screen is turned", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(PHONE);
    await openApp(mapPage, TWO_KEYED);
    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await page.setViewportSize(PHONE_ON_ITS_SIDE);
    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await page.setViewportSize(DESKTOP);
    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await mapPage.mapKeyToggle.click();
    await page.setViewportSize(PHONE);
    await expect(mapPage.mapKeyToggle).toHaveAttribute("aria-expanded", "true");
  });

  test("is not put in the address or in storage", async ({ page, mapPage }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(DESKTOP);
    await openApp(mapPage, TWO_KEYED);
    const before = await page.evaluate(() => Object.keys(localStorage).sort());
    const urlBefore = page.url();

    await mapPage.mapKeyToggle.click();
    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    expect(page.url()).toBe(urlBefore);
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(
      before,
    );
  });

  test("steps aside while the credits are open and returns when they close", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(PHONE);
    await openApp(mapPage, TWO_KEYED);
    await expect(mapPage.mapKey).toBeVisible();

    await mapPage.creditsButton.click();
    await expect(mapPage.creditsRegion).toBeVisible();
    await expect(mapPage.mapKey).toBeHidden();

    await page.keyboard.press("Escape");
    await expect(mapPage.creditsRegion).toBeHidden();
    await expect(mapPage.mapKey).toBeVisible();
  });

  test("scrolls inside its own height and never reaches the controls", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize({ width: 1440, height: 640 });
    await openApp(mapPage, SIX_KEYED);
    await waitForStableLayout(page);

    const body = page.getByTestId("map-key-body");
    await expect(body).toBeVisible();
    const scrolls = await body.evaluate(
      (element) => element.scrollHeight > element.clientHeight + 1,
    );
    expect(scrolls).toBe(true);
    await expect(
      mapPage.mapKey.getByRole("region", { name: "Layer keys" }),
    ).toHaveAttribute("tabindex", "0");

    const key = await mapPage.mapKey.boundingBox();
    const search = await mapPage.searchLandmark.boundingBox();
    const scale = await mapPage.scaleBar.boundingBox();
    if (!(key && search && scale)) {
      throw new Error("The key, the search pill or the scale bar has no box.");
    }
    expect(key.y).toBeGreaterThanOrEqual(search.y + search.height);
    expect(key.y + key.height).toBeLessThanOrEqual(scale.y);

    await body.evaluate((element) => {
      element.scrollTo({ top: element.scrollHeight });
    });
    // The key lists the top layer first, so the layer first in the link is last.
    await expect(page.getByTestId("map-key-earthquakes")).toBeInViewport();
  });

  test("takes no more than half of a phone's height with six layers on, and scrolls inside", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(PHONE);
    await openApp(mapPage, SIX_KEYED);
    const toggle = page.getByTestId("map-key-toggle");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await waitForStableLayout(page);

    const key = await mapPage.mapKey.boundingBox();
    if (!key) {
      throw new Error("The key has no box.");
    }
    expect(key.height).toBeLessThanOrEqual(PHONE.height / 2);
    const body = page.getByTestId("map-key-body");
    const scrolls = await body.evaluate(
      (element) => element.scrollHeight > element.clientHeight + 1,
    );
    expect(scrolls).toBe(true);
    await expect(
      mapPage.mapKey.getByRole("region", { name: "Layer keys" }),
    ).toHaveAttribute("tabindex", "0");
    // More is below the cut-off row, so the foot fades, and the head does once it has scrolled.
    await expect(body).toHaveAttribute("data-scroll-more", "below");
    await body.evaluate((element) => {
      element.scrollTo({ top: element.scrollHeight });
    });
    await expect(body).toHaveAttribute("data-scroll-more", "above");
  });

  test("draws its focus ring on a box the fade does not mask, so every edge of the ring shows", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(PHONE);
    await openApp(mapPage, SIX_KEYED);
    const toggle = page.getByTestId("map-key-toggle");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await waitForStableLayout(page);
    const body = page.getByTestId("map-key-body");
    await expect(body).toHaveAttribute("data-scroll-more", "below");
    await body.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(body).toBeFocused();

    const ring = await body.evaluate((element) => {
      const masked = (node: Element) => {
        const style = getComputedStyle(node);
        return style.maskImage !== "none" || style.webkitMaskImage !== "none";
      };
      const frame = element.parentElement as HTMLElement;
      const outline = getComputedStyle(frame).outlineStyle;
      // Nothing from the ring's box up to the page may be masked.
      const maskedAncestors: string[] = [];
      for (let node: Element | null = frame; node; node = node.parentElement) {
        if (masked(node)) {
          maskedAncestors.push(node.tagName);
        }
      }
      return {
        bodyMasked: masked(element),
        bodyHasRing: getComputedStyle(element).outlineWidth !== "0px",
        outline,
        maskedAncestors,
      };
    });
    // The fade is on the scroller and the ring on the box around it.
    expect(ring.bodyMasked).toBe(true);
    expect(ring.bodyHasRing).toBe(false);
    expect(ring.outline).not.toBe("none");
    expect(ring.maskedAncestors).toEqual([]);
  });

  for (const box of [
    PHONE,
    { width: 390, height: 600 },
    { width: 320, height: 568 },
  ]) {
    test(`keeps the key to its share of the map above the Draw toolbar at ${box.width}x${box.height}`, async ({
      page,
      mapPage,
    }) => {
      await mockLayerProviders(page);
      await page.setViewportSize(box);
      await openApp(mapPage, SIX_KEYED);
      const toggle = page.getByTestId("map-key-toggle");
      if ((await toggle.getAttribute("aria-expanded")) !== "true") {
        await toggle.click();
      }
      await mapPage.drawButton.click();
      await waitForStableLayout(page);

      const key = await mapPage.mapKey.boundingBox();
      const toolbar = await mapPage.drawToolbar.boundingBox();
      if (!(key && toolbar)) {
        throw new Error("The key and the toolbar have boxes.");
      }
      expect(key.height).toBeGreaterThanOrEqual(MAP_KEY_FLOOR_PX);
      // The key never reaches the toolbar, and takes no more than half of the
      // map above it (a gap and the key's own border of slack).
      expect(key.y + key.height).toBeLessThanOrEqual(toolbar.y);
      expect(key.height).toBeLessThanOrEqual(toolbar.y / 2 + SHARE_SLACK_PX);
    });
  }

  test("is held to half of the map above the Draw toolbar's raised row at 390x844, not to the room", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(PHONE);
    await openApp(mapPage, SIX_KEYED);
    const toggle = page.getByTestId("map-key-toggle");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await mapPage.drawButton.click();
    await waitForStableLayout(page);
    const key = await mapPage.mapKey.boundingBox();
    if (!key) {
      throw new Error("The key has no box.");
    }
    // The key rests a gap above the raised row, so the map above that row is
    // the key's bottom edge and the gap, and the key is half of it.
    const mapAboveRow = key.y + key.height + CHROME_GAP_PX;
    expect(Math.abs(key.height - mapAboveRow / 2)).toBeLessThanOrEqual(
      PIXEL_SLACK,
    );
  });
});
