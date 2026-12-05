// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** The figures of the pan and zoom measurement that need no browser. */
import { summarise } from "./summary";

/** One scripted gesture, as the page and the browser reported it. */
export interface GestureRun {
  /** Milliseconds between consecutive animation frames while the gesture ran. */
  readonly gaps: readonly number[];
  /** The duration of each long animation frame, in milliseconds. */
  readonly longFrames: readonly number[];
  /** Layouts the browser ran during the gesture. */
  readonly layouts: number;
  /** Style recalculations the browser ran during the gesture. */
  readonly styleRecalculations: number;
  /** Time spent running script during the gesture, in milliseconds. */
  readonly scriptMs: number;
  /** Time spent in layout and style recalculation during the gesture, in milliseconds. */
  readonly layoutMs: number;
}

/** What several runs of one gesture add up to. */
export interface GestureSummary {
  readonly frames: number;
  readonly medianGap: number;
  readonly p95Gap: number;
  readonly worstGap: number;
  /** The median over the runs of how many long animation frames a run had. */
  readonly longFrames: number;
  /** The median over the runs of the layouts a run had. */
  readonly layouts: number;
  readonly styleRecalculations: number;
  readonly scriptMs: number;
  readonly layoutMs: number;
}

/** The loosest figures a gesture may show before the spec fails. */
export interface GapBudget {
  readonly medianGap: number;
  readonly p95Gap: number;
  readonly worstGap: number;
}

const FULL_RANK = 100;

/**
 * The value at a percentile by nearest rank: the smallest figure that at
 * least that share of the figures is not above.
 *
 * @throws {Error} When there are no figures.
 */
export function percentile(values: readonly number[], rank: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) {
    throw new Error("There are no figures to rank.");
  }
  const index = Math.ceil((rank / FULL_RANK) * sorted.length) - 1;
  return sorted[Math.max(0, index)] as number;
}

const medianOf = (values: readonly number[]) => summarise(values).median;

/**
 * Pools the gaps of every run, so the median, the 95th percentile and the
 * worst are over all frames, and takes the median over the runs of each
 * per-run count, so one slow run does not decide it.
 */
export function summariseRuns(runs: readonly GestureRun[]): GestureSummary {
  const gaps = runs.flatMap((run) => run.gaps);
  return {
    frames: gaps.length,
    medianGap: medianOf(gaps),
    p95Gap: percentile(gaps, 95),
    worstGap: Math.max(...gaps),
    longFrames: medianOf(runs.map((run) => run.longFrames.length)),
    layouts: medianOf(runs.map((run) => run.layouts)),
    styleRecalculations: medianOf(runs.map((run) => run.styleRecalculations)),
    scriptMs: medianOf(runs.map((run) => run.scriptMs)),
    layoutMs: medianOf(runs.map((run) => run.layoutMs)),
  };
}

/** One line for each figure of a gesture that is over its budget. */
export function overBudget(
  summary: GestureSummary,
  budget: GapBudget,
  gesture: string,
): string[] {
  const checks: [string, number, number][] = [
    ["median gap", summary.medianGap, budget.medianGap],
    ["95th percentile gap", summary.p95Gap, budget.p95Gap],
    ["worst gap", summary.worstGap, budget.worstGap],
  ];
  return checks
    .filter(([, figure, limit]) => figure > limit)
    .map(
      ([name, figure, limit]) =>
        `${gesture}: ${name} ${Math.round(figure)} ms is over ${limit} ms`,
    );
}

const HEADER = [
  "Gesture",
  "Frames",
  "Median gap (ms)",
  "95th percentile gap (ms)",
  "Worst gap (ms)",
  "Long frames a run",
  "Layouts a run",
  "Style recalculations a run",
  "Script (ms) a run",
  "Layout and style (ms) a run",
];

/** A Markdown table with a row for each gesture, in whole numbers. */
export function gestureTable(
  gestures: Readonly<Record<string, GestureSummary>>,
): string {
  const rows = [
    HEADER,
    ...Object.entries(gestures).map(([name, summary]) =>
      [
        name,
        summary.frames,
        summary.medianGap,
        summary.p95Gap,
        summary.worstGap,
        summary.longFrames,
        summary.layouts,
        summary.styleRecalculations,
        summary.scriptMs,
        summary.layoutMs,
      ].map((cell) =>
        typeof cell === "number" ? `${Math.round(cell)}` : cell,
      ),
    ),
  ];
  const widths = HEADER.map((_, column) =>
    Math.max(...rows.map((row) => row[column]?.length ?? 0)),
  );
  const line = (row: readonly string[]) =>
    `| ${row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(" | ")} |`;
  const [header = [], ...body] = rows;
  return [
    line(header),
    line(widths.map((width) => "-".repeat(width))),
    ...body.map(line),
  ].join("\n");
}
