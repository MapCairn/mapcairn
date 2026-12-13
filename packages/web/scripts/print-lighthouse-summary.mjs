#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  medianRun,
  waterfallMarkdown,
} from "../../../scripts/lighthouseWaterfall.mjs";

/**
 * Prints every category score and a handful of key performance audits from
 * an `lhci collect`/`autorun` results directory, for every run; not just
 * the failing/warning ones the `treosh/lighthouse-ci-action` job log shows.
 * Also appends the same table to `$GITHUB_STEP_SUMMARY` when running in
 * GitHub Actions, so scores are visible on the run summary page without
 * digging through logs or downloading the report artifact.
 */

const CATEGORY_IDS = ["performance", "accessibility", "best-practices", "seo"];
const AUDIT_IDS = [
  "largest-contentful-paint",
  "total-blocking-time",
  "cumulative-layout-shift",
  "dom-size",
];

function formatScore(score) {
  return score === null || score === undefined
    ? "n/a"
    : String(Math.round(score * 100));
}

function readReports(directory) {
  const files = readdirSync(directory).filter(
    (name) => name.startsWith("lhr-") && name.endsWith(".json"),
  );
  return files
    .map((file) => JSON.parse(readFileSync(join(directory, file), "utf8")))
    .sort((a, b) => a.fetchTime.localeCompare(b.fetchTime));
}

/** The path of a run's page, such as `/` or `/map`, so runs of several pages can be told apart. */
function pagePath(report) {
  return new URL(report.requestedUrl).pathname;
}

function buildSummary(runs) {
  const lines = ["## Lighthouse report", ""];
  lines.push(`| Run | Page | ${CATEGORY_IDS.join(" | ")} |`);
  lines.push(`| --- | --- | ${CATEGORY_IDS.map(() => "---").join(" | ")} |`);
  for (const [index, report] of runs.entries()) {
    const scores = CATEGORY_IDS.map((id) =>
      formatScore(report.categories[id]?.score),
    );
    lines.push(
      `| ${index + 1} | ${pagePath(report)} | ${scores.join(" | ")} |`,
    );
  }
  lines.push("");
  lines.push(`| Run | Page | ${AUDIT_IDS.join(" | ")} |`);
  lines.push(`| --- | --- | ${AUDIT_IDS.map(() => "---").join(" | ")} |`);
  for (const [index, report] of runs.entries()) {
    const values = AUDIT_IDS.map(
      (id) => report.audits[id]?.displayValue ?? "n/a",
    );
    lines.push(
      `| ${index + 1} | ${pagePath(report)} | ${values.join(" | ")} |`,
    );
  }
  return lines.join("\n");
}

const resultsDir = process.argv[2] ?? ".lighthouseci";
const reports = readReports(resultsDir);

if (reports.length === 0) {
  console.log(`No Lighthouse reports found in ${resultsDir}`);
  process.exit(0);
}

const WATERFALL_PAGE = "/map";
const mapRun = medianRun(reports, WATERFALL_PAGE);
const summary = [
  buildSummary(reports),
  ...(mapRun === undefined ? [] : ["", waterfallMarkdown(mapRun)]),
].join("\n");
console.log(summary);

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
