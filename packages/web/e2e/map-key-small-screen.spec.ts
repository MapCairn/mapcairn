// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import {
  collapseCredits,
  setTextSize,
  waitForStableLayout,
} from "./support/states";

/*
 * The open map key on a small phone: clear of the search pill and the bar.
 * Where the content is taller than the room, the key scrolls inside itself,
 * reaches its first and last rows, and its focus ring is drawn inside its edge,
 * so it is not cut off, in forced colours too.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/** Two keyed layers, the shape of the exploratory test: a choropleth and a graded point layer. */
const KEYED = "#layers=world-countries,earthquakes";

const SMALL_PHONE = { width: 320, height: 568 } as const;

/** Sub-pixel slack for boxes on a fraction of a pixel. */
const PIXEL_SLACK = 1;

const PHONE = { width: 390, height: 844 } as const;

/**
 * Where the key is read, and whether the room the chrome leaves it is shorter
 * than its two layers, so that it scrolls inside itself. At 320x568 with 200%
 * text it has too little room for its header and a row, so it gives way (see
 * the test below this loop); the other sizes keep it.
 */
const CASES = [
  { viewport: SMALL_PHONE, percent: 100, scrolling: true },
  { viewport: PHONE, percent: 200, scrolling: true },
] as const;

/** How the open key's body draws its focus ring, read from the style of its frame, which carries it so the body's fade does not mask it. */
async function readRing(body: Locator) {
  return body.evaluate((scroller) => {
    const element = scroller.parentElement as HTMLElement;
    const style = getComputedStyle(element);
    const width = Number.parseFloat(style.outlineWidth);
    const offset = Number.parseFloat(style.outlineOffset);
    const box = element.getBoundingClientRect();
    const surface = element.parentElement?.getBoundingClientRect();
    return {
      width,
      offset,
      outlineStyle: style.outlineStyle,
      boxShadow: style.boxShadow,
      // How far the ring reaches outside the box: none when it is drawn inside.
      reach: Math.max(0, width + offset),
      start: box.left - (surface?.left ?? 0),
      end: (surface?.right ?? 0) - box.right,
      bottom: (surface?.bottom ?? 0) - box.bottom,
    };
  });
}

for (const { viewport, percent, scrolling } of CASES) {
  test(`the open key is clear of the search pill and the bar, shows its rows and keeps its focus ring at ${viewport.width}x${viewport.height} and ${percent}% text`, async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(viewport);
    await mapPage.goto(KEYED);
    await collapseCredits(mapPage);
    await setTextSize(page, percent);
    await mapPage.mapKeyToggle.click();
    await expect(mapPage.mapKeyToggle).toHaveAttribute("aria-expanded", "true");
    await waitForStableLayout(page);

    const body = page.getByTestId("map-key-body");
    await expect(body).toBeVisible();
    const key = await mapPage.mapKey.boundingBox();
    const pill = await mapPage.searchLandmark.boundingBox();
    const bar = await mapPage.toolBar.boundingBox();
    if (!(key && pill && bar)) {
      throw new Error("The key, the search pill or the bar has no box.");
    }
    expect(key.y, "the key starts below the search pill").toBeGreaterThan(
      pill.y + pill.height,
    );
    expect(key.y + key.height, "the key ends above the bar").toBeLessThan(
      bar.y,
    );

    const rows = await body.evaluate((element) => {
      const clip = element.getBoundingClientRect();
      const scrolls = element.scrollHeight > element.clientHeight + 1;
      const items = [...element.querySelectorAll("li")];
      const outside = (item: Element) => {
        const box = item.getBoundingClientRect();
        return box.top < clip.top - 1 || box.bottom > clip.bottom + 1;
      };
      const first = items[0];
      const last = items[items.length - 1];
      // Each end is reached by scrolling to it.
      element.scrollTo({ top: element.scrollHeight });
      const lastCut = last === undefined || outside(last);
      element.scrollTo({ top: 0 });
      const firstCut = first === undefined || outside(first);
      return {
        scrolls,
        count: items.length,
        reachable: !(lastCut || firstCut),
      };
    });
    expect(rows.count, "the rows of both layers").toBeGreaterThan(0);
    expect(rows.reachable, "the first and last rows are reached").toBe(true);
    expect(rows.scrolls, "the key scrolls inside itself in this room").toBe(
      scrolling,
    );
    await mapPage.mapKeyToggle.focus();
    await page.keyboard.press("Tab");
    await expect(body).toBeFocused();
    const ring = await readRing(body);
    expect(ring.width, "the focus ring has a width").toBeGreaterThan(0);
    expect(ring.boxShadow, "the inner ring is drawn inside").toContain("inset");
    for (const edge of [ring.start, ring.end, ring.bottom]) {
      expect(
        edge + PIXEL_SLACK,
        "room outside the box for the part of the ring that is outside it",
      ).toBeGreaterThanOrEqual(ring.reach);
    }
    await mapPage.mapKeyToggle.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.mapKeyToggle).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
}

/** The chrome's map-key slot, which is `inert` and `data-crowded` while the key gives way. */
const KEY_SLOT = '[data-chrome="map-key"]';

/** The 44 px compact target the key's toggle stops at as the text grows. */
const COMPACT_TARGET_PX = 44;

test("at 320x568 and 200% text the chip stays 44 px on the map and the open key gives way, then returns at 100%", async ({
  page,
  mapPage,
}) => {
  await mockLayerProviders(page);
  await page.setViewportSize(SMALL_PHONE);
  await mapPage.goto(KEYED);
  await collapseCredits(mapPage);
  await setTextSize(page, 200);
  const slot = page.locator(KEY_SLOT);
  await expect(mapPage.mapKeyToggle, "the chip is on the map").toBeVisible();
  await expect(slot).toHaveAttribute("data-crowded", "false");
  const chip = await mapPage.mapKeyToggle.boundingBox();
  expect(chip?.height, "the chip stops growing at 44 px").toBeCloseTo(
    COMPACT_TARGET_PX,
    0,
  );

  await mapPage.mapKeyToggle.click();
  await waitForStableLayout(page);
  await expect(slot, "the open key has too little room").toHaveAttribute(
    "data-crowded",
    "true",
  );
  await expect(slot, "and cannot be reached").toHaveAttribute("inert", "");
  await expect(mapPage.mapKeyToggle).toBeHidden();

  await setTextSize(page, 100);
  await expect(slot).toHaveAttribute("data-crowded", "false");
  await expect(
    mapPage.mapKeyToggle,
    "the key returns when the text is smaller",
  ).toBeVisible();
});

// 568x320 has under 48 px of room at 100% and the key gave way there before this
// change too: the unit tests pin that the rule at the default size is unchanged.
for (const viewport of [{ width: 640, height: 360 }] as const) {
  test(`at ${viewport.width}x${viewport.height} and 100% text the key keeps its old rule: the chip shows and opens`, async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(viewport);
    await mapPage.goto(KEYED);
    await collapseCredits(mapPage);
    const slot = page.locator(KEY_SLOT);
    await expect(slot).toHaveAttribute("data-crowded", "false");
    await expect(mapPage.mapKeyToggle).toBeVisible();
    await mapPage.mapKeyToggle.click();
    await waitForStableLayout(page);
    await expect(slot).toHaveAttribute("data-crowded", "false");
    await expect(mapPage.mapKeyToggle).toHaveAttribute("aria-expanded", "true");
  });
}

test("the key's focus ring stays drawn, inside its edge, in forced colours, with the key scrolled", async ({
  page,
  mapPage,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await mockLayerProviders(page);
  await page.setViewportSize(SMALL_PHONE);
  await mapPage.goto(KEYED);
  await collapseCredits(mapPage);
  await mapPage.mapKeyToggle.click();
  await waitForStableLayout(page);
  const body = page.getByTestId("map-key-body");
  await body.evaluate((element) => {
    element.scrollTo({ top: element.scrollHeight });
  });
  await mapPage.mapKeyToggle.focus();
  await page.keyboard.press("Tab");
  await expect(body).toBeFocused();

  const ring = await readRing(body);
  expect(ring.outlineStyle, "an outline, which forced colours keep").not.toBe(
    "none",
  );
  expect(ring.width).toBeGreaterThan(0);
  expect(ring.reach, "none of the ring is outside the box").toBe(0);
});
