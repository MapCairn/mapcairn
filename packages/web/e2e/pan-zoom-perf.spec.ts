// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { CDPSession, Page } from "@playwright/test";
import {
  type GapBudget,
  type GestureRun,
  gestureTable,
  overBudget,
  summariseRuns,
} from "../scripts/speed/frameStats";
import { expect, test } from "./fixtures";

/**
 * Pans, zooms and hovers over the playground under a throttled processor and prints how
 * smooth each gesture was: the gaps between animation frames, the long
 * animation frames, and the layouts, style recalculations and script time the
 * browser spent during it. The numbers are in "Panning and zooming" in the
 * performance guide. Run it with `pnpm --filter @mapcairn/web run perf:pan-zoom`,
 * which sets the run count (`MAPCAIRN_PERF_RUNS`) and shows the table.
 */
const RUNS = Number(process.env.MAPCAIRN_PERF_RUNS || 3);

/** How many times slower than the machine the page's processor runs. */
const CPU_THROTTLE = 4;

/** Pointer moves of a hover, with no button down: the map redraws only its readout. */
const HOVER_MOVES = 80;

const START_VIEW = "#map=10/-33.92/18.42";

/** Pointer moves in a drag, each a few pixels, so a pan has many view changes. */
const DRAG_STEPS = 80;
const DRAG_STEP_PX = 5;

/** Wheel notches in a zoom, spread out so the engine's own easing runs between them. */
const WHEEL_NOTCHES = 24;
const WHEEL_NOTCH_DELTA = -80;
const WHEEL_NOTCH_PAUSE_MS = 16;

const MS_PER_SECOND = 1000;

/**
 * The loosest gaps a gesture may show. A frame is 16.7 ms at 60 Hz. On the
 * machine the guide's figures come from, the median gap under the 4x throttle
 * is 33 ms, the 95th percentile 50 ms and the worst gap about 100 ms, in every
 * run. The limits are six, five and ten times those: a median of six frames
 * missed, or a second with no frame at all, fails, and a slower runner does
 * not. They are not a target; the table is. What moves when the interface does
 * less is the layout and style counts and the script time beside the gaps.
 */
const BUDGET: GapBudget = { medianGap: 200, p95Gap: 250, worstGap: 1000 };

interface PageRecording {
  readonly gaps: number[];
  readonly longFrames: number[];
}

declare global {
  interface Window {
    __mapcairnFrames?: { stop(): PageRecording };
  }
}

/** Starts recording frame gaps and long animation frames in the page. */
function startRecording(): void {
  const gaps: number[] = [];
  const longFrames: number[] = [];
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      longFrames.push(entry.duration);
    }
  });
  observer.observe({ type: "long-animation-frame", buffered: false });
  let running = true;
  let last = 0;
  const tick = (now: number) => {
    if (last !== 0) {
      gaps.push(now - last);
    }
    last = now;
    if (running) {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
  window.__mapcairnFrames = {
    stop: () => {
      running = false;
      observer.disconnect();
      return { gaps, longFrames };
    },
  };
}

/** Counters the browser keeps, which a gesture's end less its start gives. */
interface BrowserCounters {
  readonly layouts: number;
  readonly styleRecalculations: number;
  readonly scriptSeconds: number;
  readonly layoutSeconds: number;
}

async function countersOf(cdp: CDPSession): Promise<BrowserCounters> {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const read = (name: string) =>
    metrics.find((metric) => metric.name === name)?.value ?? 0;
  return {
    layouts: read("LayoutCount"),
    styleRecalculations: read("RecalcStyleCount"),
    scriptSeconds: read("ScriptDuration"),
    layoutSeconds: read("LayoutDuration") + read("RecalcStyleDuration"),
  };
}

/** Records one gesture: the frames the page drew and what the browser counted. */
async function record(
  page: Page,
  cdp: CDPSession,
  gesture: () => Promise<void>,
): Promise<GestureRun> {
  await page.evaluate(startRecording);
  const before = await countersOf(cdp);
  await gesture();
  const after = await countersOf(cdp);
  const { gaps, longFrames } = await page.evaluate(() =>
    (window.__mapcairnFrames as { stop(): PageRecording }).stop(),
  );
  return {
    gaps,
    longFrames,
    layouts: after.layouts - before.layouts,
    styleRecalculations: after.styleRecalculations - before.styleRecalculations,
    scriptMs: (after.scriptSeconds - before.scriptSeconds) * MS_PER_SECOND,
    layoutMs: (after.layoutSeconds - before.layoutSeconds) * MS_PER_SECOND,
  };
}

test.describe("panning and zooming under a throttled processor @perf", () => {
  test("keeps the frames of a drag pan and a wheel zoom inside the budget", async ({
    page,
    mapPage,
    isMobile,
    browserName,
  }) => {
    test.skip(isMobile || browserName !== "chromium", "Desktop Chromium only.");
    test.setTimeout(RUNS * 60_000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const pans: GestureRun[] = [];
    const zooms: GestureRun[] = [];
    const hovers: GestureRun[] = [];

    for (let run = 0; run < RUNS; run += 1) {
      await mapPage.goto(START_VIEW);
      const box = await mapPage.host.boundingBox();
      expect(box, "the map has a box").not.toBeNull();
      const centre = {
        x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
        y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
      };
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });
      try {
        pans.push(
          await record(page, cdp, async () => {
            await page.mouse.move(centre.x, centre.y);
            await page.mouse.down();
            for (let step = 1; step <= DRAG_STEPS; step += 1) {
              await page.mouse.move(
                centre.x + step * DRAG_STEP_PX,
                centre.y + step * (DRAG_STEP_PX / 2),
              );
            }
            await page.mouse.up();
          }),
        );
        await expect(mapPage.host).toHaveAttribute("aria-busy", "false");
        zooms.push(
          await record(page, cdp, async () => {
            await page.mouse.move(centre.x, centre.y);
            for (let notch = 0; notch < WHEEL_NOTCHES; notch += 1) {
              await page.mouse.wheel(0, WHEEL_NOTCH_DELTA);
              await page.waitForTimeout(WHEEL_NOTCH_PAUSE_MS);
            }
          }),
        );
        await expect(mapPage.host).toHaveAttribute("aria-busy", "false");
        hovers.push(
          await record(page, cdp, async () => {
            for (let move = 1; move <= HOVER_MOVES; move += 1) {
              await page.mouse.move(
                centre.x + move * DRAG_STEP_PX,
                centre.y + move * (DRAG_STEP_PX / 2),
              );
            }
          }),
        );
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    }

    const summaries = {
      "Drag pan": summariseRuns(pans),
      "Wheel zoom": summariseRuns(zooms),
      "Pointer move": summariseRuns(hovers),
    };
    const table = gestureTable(summaries);
    console.log(
      `\nPanning and zooming, ${RUNS} runs, ${CPU_THROTTLE}x processor throttle\n${table}\n`,
    );
    test.info().annotations.push({ type: "perf", description: table });

    const problems = Object.entries(summaries).flatMap(([name, summary]) =>
      overBudget(summary, BUDGET, name),
    );
    expect(problems, problems.join("\n")).toEqual([]);
  });
});
