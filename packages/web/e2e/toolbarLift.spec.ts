// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { collapseCredits } from "./support/states";

/** Paris, at a zoom where a few hundred pixels is a few hundred metres. */
const START = "#map=15.00/48.85660/2.35220";

/** Frames to keep recording after an action, so a late lift is still seen. */
const SETTLE_FRAMES = 12;

/** The tolerance, in px, for two gaps to count as the same. */
const GAP_TOLERANCE = 0.5;

/** A frame in which a bottom slot or the map key was not where it rests. */
interface OffFrame {
  readonly frame: number;
  readonly slot: string;
  /**
   * The space between the slot's bottom and the toolbar's top (for the map
   * key, the bottom row's top); negative is an overlap.
   */
  readonly gap: number;
  /** The space the slot rests at, which it has once the frames have settled. */
  readonly settledGap: number;
}

/**
 * Records, on every animation frame while `action` runs and for a few frames
 * after it, the space between each bottom slot and the draw toolbar, and
 * between the map key (while it shows) and the bottom row it rests above, and
 * returns each frame whose space was an overlap or was not the one the slot
 * rests at (the last one recorded, once the frames have settled). A slot
 * that trails a toolbar that grows is over it (a negative space); one that
 * trails a toolbar that shrinks floats too high. A sample is read from a
 * ResizeObserver callback that runs after `MapChrome`'s own in the same frame,
 * so it is the state the frame is about to draw, at the error the browser
 * raises when a slot changed size too late in a frame for any observer to be
 * told (also before it is drawn), and again once each frame has been drawn, to
 * see a slot that drifts afterwards (for example one that slides).
 */
async function offFramesDuring(
  mapPage: MapPage,
  action: () => Promise<void>,
): Promise<OffFrame[]> {
  const { page } = mapPage;
  const label = mapPage.messages["tools.draw.toolbar"];
  await page.evaluate((toolbarLabel) => {
    const gaps: { frame: number; slot: string; gap: number }[] = [];
    let frame = 0;
    const state = { running: true, gaps };
    const channel = new MessageChannel();
    let sizesAtLastObserver: string | null = null;
    /** The toolbar's top and the heights the chrome measures, rounded. */
    const sizes = (bar: DOMRect) =>
      [
        bar.top,
        ...["bottom-start", "bottom-end", "map-key"].map(
          (slot) =>
            document
              .querySelector(`[data-chrome="${slot}"]`)
              ?.getBoundingClientRect().height ?? 0,
        ),
      ]
        .map((value) => Math.round(value))
        .join();
    const sample = (afterObservers: boolean) => {
      const toolbar = document.querySelector(
        `[role="toolbar"][aria-label="${toolbarLabel}"]`,
      );
      if (!toolbar) {
        return;
      }
      const bar = toolbar.getBoundingClientRect();
      // Between observer rounds a sample is only valid while nothing has moved
      // or changed size since the last one: a change made after the frame was
      // drawn (the readout growing as the pointer enters the map, the text
      // size) forces a layout that no observer has answered yet.
      const now = sizes(bar);
      if (!afterObservers && now !== sizesAtLastObserver) {
        return;
      }
      sizesAtLastObserver = now;
      frame += 1;
      const rowTops: number[] = [];
      for (const slot of ["bottom-start", "bottom-end"]) {
        const box = document
          .querySelector(`[data-chrome="${slot}"]`)
          ?.getBoundingClientRect();
        if (box && box.height > 0) {
          rowTops.push(box.top);
        }
        if (
          box &&
          box.height > 0 &&
          box.left < bar.right &&
          box.right > bar.left
        ) {
          gaps.push({ frame, slot, gap: bar.top - box.bottom });
        }
      }
      // The map key rests a gap above the lifted bottom row, so a key that
      // trails the row is measured against the row, not the toolbar.
      const key = document.querySelector<HTMLElement>(
        '[data-chrome="map-key"]',
      );
      const keyBox = key?.getBoundingClientRect();
      if (
        key &&
        keyBox &&
        keyBox.height > 0 &&
        key.dataset.crowded !== "true" &&
        rowTops.length > 0
      ) {
        gaps.push({
          frame,
          slot: "map-key",
          gap: Math.min(...rowTops) - keyBox.bottom,
        });
      }
    };
    // Created after `MapChrome`'s own observer, so in a frame it is told of a
    // size change after `MapChrome` has answered it and before the frame is
    // drawn: the state it reads is the one that would be painted.
    const observer = new ResizeObserver(() => sample(true));
    // A slot that changes size after the observers' first round in a frame is
    // reported to no observer until the next frame, and the browser says so
    // with this error once the frame's rounds are done and before it is drawn.
    // A sample here sees the slot that no observer has answered. That is the
    // only frame that can paint a stale lift and that the samples above miss,
    // so sampling at this error, not on every frame, is enough; it is an
    // ordinary window error event, and no fixture fails a test on it. The
    // heartbeat below samples after each frame is drawn, which catches a
    // slot that drifts with no size change at all.
    const onLoopError = (event: ErrorEvent) => {
      if (event.message.includes("ResizeObserver loop")) {
        sample(true);
      }
    };
    window.addEventListener("error", onLoopError);
    const watched = new Set<Element>();
    const watch = () => {
      const targets = document.querySelectorAll(
        `[role="toolbar"][aria-label="${toolbarLabel}"], [data-chrome="bottom-centre"], [data-chrome="bottom-start"], [data-chrome="bottom-end"], [data-chrome="map-key"]`,
      );
      for (const target of targets) {
        if (!watched.has(target)) {
          watched.add(target);
          observer.observe(target);
        }
      }
    };
    new MutationObserver(watch).observe(document.body, {
      childList: true,
      subtree: true,
    });
    watch();
    const heartbeat = () => {
      sample(false);
      if (state.running) {
        requestAnimationFrame(() => channel.port2.postMessage(null));
      } else {
        observer.disconnect();
        window.removeEventListener("error", onLoopError);
      }
    };
    channel.port1.onmessage = heartbeat;
    channel.port2.postMessage(null);
    (window as unknown as { __lift: typeof state }).__lift = state;
  }, label);
  await action();
  await page.evaluate(async (frames) => {
    for (let index = 0; index < frames; index += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, SETTLE_FRAMES);
  const gaps = await page.evaluate(() => {
    const state = (
      window as unknown as {
        __lift: {
          running: boolean;
          gaps: { frame: number; slot: string; gap: number }[];
        };
      }
    ).__lift;
    state.running = false;
    return state.gaps;
  });
  return gaps.flatMap((sample) => {
    const settledGap = gaps
      .filter((last) => last.slot === sample.slot)
      .at(-1)?.gap;
    const over = sample.gap < -GAP_TOLERANCE;
    const moved =
      settledGap !== undefined &&
      Math.abs(sample.gap - settledGap) > GAP_TOLERANCE;
    return settledGap !== undefined && (over || moved)
      ? [{ ...sample, settledGap }]
      : [];
  });
}

async function setTextSize(page: Page, size: string): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = value;
  }, size);
}

/**
 * `grows` is whether larger text makes the toolbar taller. On a small phone
 * it is already at its cap (half the screen, with the controls scrolling
 * inside), so only the phone proves a toolbar that changes height.
 */
const VIEWPORTS = [
  { name: "a phone", width: 390, height: 844, grows: true },
  { name: "a small phone", width: 320, height: 568, grows: false },
] as const;

/** The languages and motion settings the frames are recorded in. With motion, the sheet's lift slides, and the toolbar's must not. */
const SETTINGS = [
  { language: "en", motion: "reduce" },
  { language: "en", motion: "no-preference" },
  { language: "af", motion: "reduce" },
] as const;

for (const { language, motion } of SETTINGS) {
  test.describe(`bottom slots follow the draw toolbar (${language}, motion ${motion})`, () => {
    test.use({
      reducedMotion: motion,
      fastCredits: true,
      language: language === "af" ? "af" : null,
    });

    for (const { name, width, height, grows } of VIEWPORTS) {
      test(`every frame has the bottom slots at rest above the toolbar as it opens, gets its first point and measure, and changes text size on ${name}`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize({ width, height });
        await mapPage.goto(`${START}&layers=earthquakes`);
        await collapseCredits(mapPage);
        // The key must be on screen, or its frames prove nothing.
        await expect(mapPage.mapKey).toBeVisible();
        const map = await mapPage.mapSize();

        expect
          .soft(
            await offFramesDuring(mapPage, () => mapPage.startDrawing()),
            "while the toolbar opens",
          )
          .toEqual([]);
        expect
          .soft(
            await offFramesDuring(mapPage, () => mapPage.drawAddPoint.click()),
            "at the first point",
          )
          .toEqual([]);
        expect
          .soft(
            await offFramesDuring(mapPage, () =>
              mapPage.tapMap([map.width * 0.5, map.height * 0.2]),
            ),
            "at the first measure",
          )
          .toEqual([]);
        const heightBefore = (await mapPage.drawToolbar.boundingBox())?.height;
        expect
          .soft(
            await offFramesDuring(mapPage, () => setTextSize(page, "150%")),
            "as the text grows",
          )
          .toEqual([]);
        // The text size must really change the toolbar's height, or the
        // frames above prove nothing about a toolbar that changes height.
        if (grows) {
          expect(
            (await mapPage.drawToolbar.boundingBox())?.height,
          ).toBeGreaterThan(heightBefore ?? Number.POSITIVE_INFINITY);
        }
        expect
          .soft(
            await offFramesDuring(mapPage, () => setTextSize(page, "100%")),
            "as the text shrinks",
          )
          .toEqual([]);
      });
    }
  });
}
