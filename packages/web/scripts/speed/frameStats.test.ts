// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  type GestureRun,
  gestureTable,
  overBudget,
  percentile,
  summariseRuns,
} from "./frameStats";

const run = (overrides: Partial<GestureRun> = {}): GestureRun => ({
  gaps: [16, 17, 16, 50],
  longFrames: [60, 90],
  layouts: 10,
  styleRecalculations: 12,
  scriptMs: 100,
  layoutMs: 40,
  ...overrides,
});

describe("percentile", () => {
  it("takes the nearest rank, so the 95th of twenty gaps is the nineteenth", () => {
    const gaps = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(percentile(gaps, 95)).toBe(19);
    expect(percentile(gaps, 50)).toBe(10);
    expect(percentile([7], 95)).toBe(7);
  });

  it("does not depend on the order of the figures", () => {
    expect(percentile([5, 1, 3], 100)).toBe(5);
  });

  it("refuses to rank nothing", () => {
    expect(() => percentile([], 50)).toThrow("no figures");
  });
});

describe("summariseRuns", () => {
  it("pools the gaps of every run and takes the median of the per-run counts", () => {
    const summary = summariseRuns([
      run({ gaps: [10, 20], longFrames: [], layouts: 4 }),
      run({ gaps: [30, 40], longFrames: [70], layouts: 8 }),
      run({ gaps: [50, 60], longFrames: [70, 80, 90], layouts: 6 }),
    ]);
    expect(summary.frames).toBe(6);
    expect(summary.medianGap).toBe(35);
    expect(summary.p95Gap).toBe(60);
    expect(summary.worstGap).toBe(60);
    expect(summary.longFrames).toBe(1);
    expect(summary.layouts).toBe(6);
  });

  it("counts the long frames and layouts of a run, not of all runs together", () => {
    const summary = summariseRuns([run(), run()]);
    expect(summary.longFrames).toBe(2);
  });
});

describe("overBudget", () => {
  const budget = { medianGap: 40, p95Gap: 120, worstGap: 400 };

  it("says nothing while every figure is inside the budget", () => {
    expect(
      overBudget(
        { ...summariseRuns([run({ gaps: [30, 30, 30, 30, 100] })]) },
        budget,
        "Drag pan",
      ),
    ).toEqual([]);
  });

  it("names each figure that is over, with the figure and the limit", () => {
    const problems = overBudget(
      summariseRuns([run({ gaps: [200, 300, 500] })]),
      budget,
      "Wheel zoom",
    );
    expect(problems).toEqual([
      "Wheel zoom: median gap 300 ms is over 40 ms",
      "Wheel zoom: 95th percentile gap 500 ms is over 120 ms",
      "Wheel zoom: worst gap 500 ms is over 400 ms",
    ]);
  });
});

describe("gestureTable", () => {
  it("sets the gestures side by side in whole units", () => {
    const table = gestureTable({
      "Drag pan": summariseRuns([run()]),
    });
    const [header, rule, row] = table.split("\n");
    expect(header).toContain("Gesture");
    expect(header).toContain("Median gap (ms)");
    expect(rule).toMatch(/^\| -+ \|/);
    expect(row).toContain("Drag pan");
    expect(row).toContain("17");
  });
});
