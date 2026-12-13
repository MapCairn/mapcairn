// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Turns a Lighthouse report (the JSON `lhci collect` writes, one run of one
 * page) into a short Markdown section for the job summary: the largest
 * contentful paint element and its timing, every request sorted by start, when
 * the engine chunk is fetched relative to the interface chunk, and the longest
 * main-thread tasks and the scripts that cost the most processor time.
 *
 * It only reads audits the report already holds and never makes a request.
 * Audits a Lighthouse version does not produce are skipped, so the section
 * degrades to what the report has. The newer insight audits and the older
 * audits they replaced are both read.
 */

const BYTES_PER_KIB = 1024;
const DEFAULT_MAX_ROWS = 80;
const DEFAULT_MAX_TASKS = 10;
const MAX_LABEL_LENGTH = 100;

/**
 * The files whose timing the section calls out, by build file name, first
 * match wins. The worker is listed before the engine because its name starts
 * with the engine's.
 */
const ROLES = [
  { role: "worker", pattern: /\/maplibre-gl-worker-[^/]*\.js(?:$|\?)/ },
  { role: "engine", pattern: /\/maplibre-gl-[^/]*\.js(?:$|\?)/ },
  { role: "interface", pattern: /\/elements-[^/]*\.js(?:$|\?)/ },
];

/**
 * Request times are as the runner observed them, while the LCP and the task
 * times are Lighthouse's simulated mobile values (its CPU and network
 * throttling model), so the two do not share a clock.
 */
const SCALE_NOTE =
  "Request start and end times are observed on the runner without throttling; the LCP and the task times are Lighthouse's simulated mobile values. They are on different time scales: read the order of the requests and the gaps between them, not their times against the LCP.";

/** @param {string} url */
function roleOf(url) {
  return ROLES.find(({ pattern }) => pattern.test(url))?.role ?? "";
}

/**
 * @param {string} url
 * @param {string} origin
 */
function shorten(url, origin) {
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  const label =
    parsed?.origin === origin ? `${parsed.pathname}${parsed.search}` : url;
  return label.length > MAX_LABEL_LENGTH
    ? `${label.slice(0, MAX_LABEL_LENGTH)}...`
    : label;
}

/** @param {any} report */
function originOf(report) {
  return new URL(report.requestedUrl).origin;
}

/**
 * Each requested URL mapped to the URL that led to it, from the request
 * chains Lighthouse keeps (the older `critical-request-chains` audit or the
 * `network-dependency-tree-insight`). Lighthouse records no initiator for a
 * request outside those chains, so the map covers the render-critical ones.
 * @param {any} report
 * @returns {Map<string, string>}
 */
export function initiators(report) {
  const parents = new Map();
  const audit =
    report.audits["network-dependency-tree-insight"] ??
    report.audits["critical-request-chains"];
  const details = audit?.details;
  const chainSets = [
    details?.chains,
    ...(details?.items ?? []).map((entry) => entry?.value?.chains),
  ];
  /**
   * @param {any} node
   * @param {string | undefined} parent
   */
  const walk = (node, parent) => {
    const url = node.request?.url ?? node.url;
    if (parent !== undefined && url !== undefined) {
      parents.set(url, parent);
    }
    for (const child of Object.values(node.children ?? {})) {
      walk(child, url);
    }
  };
  for (const chains of chainSets) {
    for (const chain of Object.values(chains ?? {})) {
      walk(chain, undefined);
    }
  }
  return parents;
}

/**
 * Every request of the load, sorted by start (milliseconds from navigation
 * start), with its end, sizes, type, the role of the engine and interface
 * chunks and, where Lighthouse knows it, the initiator.
 * @param {any} report
 */
export function waterfallRows(report) {
  const items = report.audits["network-requests"]?.details?.items ?? [];
  const origin = originOf(report);
  const parents = initiators(report);
  return items
    .map((request) => ({
      start: Math.round(request.networkRequestTime),
      end: Math.round(request.networkEndTime),
      transferSize: request.transferSize,
      resourceSize: request.resourceSize,
      type: request.resourceType,
      role: roleOf(request.url),
      initiator: parents.has(request.url)
        ? shorten(parents.get(request.url), origin)
        : "",
      label: shorten(request.url, origin),
    }))
    .sort((a, b) => a.start - b.start);
}

/**
 * When the engine chunk starts relative to the interface chunk, the order the
 * mount fetches them in. Undefined when the load did not request one of them.
 * @param {ReturnType<typeof waterfallRows>} rows
 */
export function engineTiming(rows) {
  const engine = rows.find((row) => row.role === "engine");
  const chunk = rows.find((row) => row.role === "interface");
  if (engine === undefined || chunk === undefined) {
    return undefined;
  }
  return {
    engineStart: engine.start,
    interfaceStart: chunk.start,
    interfaceEnd: chunk.end,
    engineAfterInterfaceEnd: engine.start - chunk.end,
  };
}

/**
 * The largest contentful paint time, its element and its phases, from the
 * LCP breakdown insight or the older LCP element audit.
 * @param {any} report
 */
export function lcpElement(report) {
  const details = (
    report.audits["lcp-breakdown-insight"] ??
    report.audits["largest-contentful-paint-element"]
  )?.details;
  let node;
  const phases = [];
  for (const entry of details?.items ?? []) {
    if (entry.type === "node") {
      node = entry;
    }
    for (const row of entry.type === "table" ? entry.items : []) {
      const label = row.label ?? row.phase;
      const duration = row.duration ?? row.timing;
      if (row.node !== undefined) {
        node = row.node;
      } else if (label !== undefined && typeof duration === "number") {
        phases.push({ label, duration: Math.round(duration) });
      }
    }
  }
  const time = report.audits["largest-contentful-paint"]?.numericValue;
  return {
    time: time === undefined ? undefined : Math.round(time),
    selector: node?.selector ?? "",
    label: node?.nodeLabel ?? "",
    phases,
  };
}

/**
 * The longest tasks that held the main thread, longest first.
 * @param {any} report
 * @param {number} limit
 */
export function longestTasks(report, limit) {
  const items = report.audits["long-tasks"]?.details?.items ?? [];
  return [...items].sort((a, b) => b.duration - a.duration).slice(0, limit);
}

/**
 * The scripts and pages that cost the most processor time, most first.
 * @param {any} report
 * @param {number} limit
 */
export function longestScripts(report, limit) {
  const items = report.audits["bootup-time"]?.details?.items ?? [];
  return [...items].sort((a, b) => b.total - a.total).slice(0, limit);
}

/**
 * The run of a page with the median largest contentful paint (the lower of two
 * middle runs), so one summary stands for the page. A run with no LCP (one that
 * painted nothing) is left out.
 * @param {readonly any[]} reports
 * @param {string} path
 */
export function medianRun(reports, path) {
  const runs = reports
    .filter(
      (report) =>
        new URL(report.requestedUrl).pathname === path &&
        typeof report.audits["largest-contentful-paint"]?.numericValue ===
          "number",
    )
    .sort(
      (a, b) =>
        a.audits["largest-contentful-paint"].numericValue -
        b.audits["largest-contentful-paint"].numericValue,
    );
  return runs[Math.floor((runs.length - 1) / 2)];
}

/** @param {number | undefined} bytes */
function kib(bytes) {
  return bytes === undefined
    ? "n/a"
    : `${(bytes / BYTES_PER_KIB).toFixed(1)} KB`;
}

/** A table cell: a pipe would end it early. @param {string} text */
function cell(text) {
  return text.replaceAll("|", "\\|");
}

/** @param {ReturnType<typeof engineTiming>} timing */
function engineLine(timing) {
  if (timing === undefined) {
    return "Engine chunk: not requested in this load.";
  }
  const gap = timing.engineAfterInterfaceEnd;
  const when =
    gap >= 0
      ? `${gap} ms after the interface chunk ends`
      : `${-gap} ms before the interface chunk ends`;
  return `The engine chunk starts ${when} (interface chunk ${timing.interfaceStart} to ${timing.interfaceEnd} ms, engine from ${timing.engineStart} ms).`;
}

/** @param {ReturnType<typeof lcpElement>} lcp */
function lcpLines(lcp) {
  const element =
    lcp.selector === "" ? "no element reported" : `\`${lcp.selector}\``;
  const text = lcp.label === "" ? "" : ` (${cell(lcp.label)})`;
  const phases = lcp.phases.map(
    (phase) => `${phase.label} ${phase.duration} ms`,
  );
  return [
    `LCP: ${lcp.time ?? "n/a"} ms, element ${element}${text}.`,
    ...(phases.length > 0 ? [`Phases: ${phases.join(", ")}.`] : []),
  ];
}

/**
 * @param {ReturnType<typeof waterfallRows>} rows
 * @param {number} maxRows
 */
function requestTable(rows, maxRows) {
  if (rows.length === 0) {
    return ["No network requests in the report."];
  }
  const lines = [
    "| Start (ms) | End (ms) | Transfer | Size | Type | Role | Initiator | URL |",
    "| ---: | ---: | ---: | ---: | --- | --- | --- | --- |",
  ];
  for (const row of rows.slice(0, maxRows)) {
    lines.push(
      `| ${row.start} | ${row.end} | ${kib(row.transferSize)} | ${kib(row.resourceSize)} | ${row.type} | ${row.role} | ${cell(row.initiator)} | ${cell(row.label)} |`,
    );
  }
  if (rows.length > maxRows) {
    lines.push("", `${rows.length - maxRows} more requests not shown.`);
  }
  return lines;
}

/**
 * @param {any} report
 * @param {number} limit
 * @param {string} origin
 */
function mainThreadLines(report, limit, origin) {
  const tasks = longestTasks(report, limit);
  const scripts = longestScripts(report, limit);
  const lines = ["", "Longest main-thread tasks:", ""];
  if (tasks.length === 0) {
    lines.push("None reported (Lighthouse lists tasks over 50 ms).");
  } else {
    lines.push("| Start (ms) | Duration (ms) | URL |", "| ---: | ---: | --- |");
    for (const task of tasks) {
      lines.push(
        `| ${Math.round(task.startTime)} | ${Math.round(task.duration)} | ${cell(shorten(task.url ?? "", origin))} |`,
      );
    }
  }
  lines.push("", "Processor time by script:", "");
  if (scripts.length === 0) {
    lines.push("Not reported.");
  } else {
    lines.push(
      "| Total (ms) | Script (ms) | Parse (ms) | URL |",
      "| ---: | ---: | ---: | --- |",
    );
    for (const script of scripts) {
      lines.push(
        `| ${Math.round(script.total)} | ${Math.round(script.scripting)} | ${Math.round(script.scriptParseCompile)} | ${cell(shorten(script.url, origin))} |`,
      );
    }
  }
  return lines;
}

/**
 * The job-summary section for one run: LCP element and timing, the engine
 * chunk's start against the interface chunk, the requests by start, and the
 * main-thread cost.
 * @param {any} report
 * @param {{ maxRows?: number, maxTasks?: number }} [options]
 */
export function waterfallMarkdown(report, options = {}) {
  const rows = waterfallRows(report);
  const path = new URL(report.requestedUrl).pathname;
  return [
    `### Load waterfall: ${path}`,
    "",
    ...lcpLines(lcpElement(report)),
    "",
    engineLine(engineTiming(rows)),
    "",
    SCALE_NOTE,
    "",
    ...requestTable(rows, options.maxRows ?? DEFAULT_MAX_ROWS),
    ...mainThreadLines(
      report,
      options.maxTasks ?? DEFAULT_MAX_TASKS,
      originOf(report),
    ),
  ].join("\n");
}
