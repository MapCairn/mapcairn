// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  engineTiming,
  initiators,
  lcpElement,
  longestScripts,
  longestTasks,
  medianRun,
  waterfallMarkdown,
  waterfallRows,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lighthouseWaterfall.mjs";

const ORIGIN = "http://localhost:4173";

interface Request {
  readonly url: string;
  readonly start: number;
  readonly end: number;
  readonly transfer?: number;
  readonly size?: number;
  readonly type?: string;
}

function item(request: Request) {
  return {
    url: request.url,
    networkRequestTime: request.start,
    networkEndTime: request.end,
    transferSize: request.transfer ?? 1000,
    resourceSize: request.size ?? 2000,
    resourceType: request.type ?? "Script",
    priority: "High",
  };
}

const REQUESTS: readonly Request[] = [
  { url: `${ORIGIN}/assets/js/elements-abc.js`, start: 300, end: 700 },
  { url: `${ORIGIN}/map`, start: 5, end: 80, type: "Document" },
  { url: `${ORIGIN}/assets/js/maplibre-gl-def.js`, start: 900, end: 1500 },
  {
    url: `${ORIGIN}/assets/js/maplibre-gl-worker-ghi.js`,
    start: 1600,
    end: 1900,
  },
  { url: "https://tiles.example/12/1/2.pbf?a=1|2", start: 2000, end: 2200 },
];

function report(overrides: Record<string, unknown> = {}) {
  return {
    requestedUrl: `${ORIGIN}/map`,
    audits: {
      "largest-contentful-paint": { numericValue: 4321.6 },
      "network-requests": { details: { items: REQUESTS.map(item) } },
      ...overrides,
    },
  };
}

describe("waterfallRows", () => {
  it("sorts every request by start and keeps start, end, sizes and type", () => {
    const rows = waterfallRows(report());

    expect(rows.map((row: { start: number }) => row.start)).toEqual([
      5, 300, 900, 1600, 2000,
    ]);
    expect(rows[0]).toMatchObject({
      end: 80,
      transferSize: 1000,
      resourceSize: 2000,
      type: "Document",
    });
  });

  it("shortens a same-origin URL to its path and leaves another origin whole", () => {
    const rows = waterfallRows(report());

    expect(rows[1].label).toBe("/assets/js/elements-abc.js");
    expect(rows[4].label).toBe("https://tiles.example/12/1/2.pbf?a=1|2");
  });

  it("names the role of the engine, its worker and the interface chunk", () => {
    const roles = waterfallRows(report()).map(
      (row: { role: string }) => row.role,
    );

    expect(roles).toEqual(["", "interface", "engine", "worker", ""]);
  });

  it("is empty when the report has no network audit", () => {
    expect(
      waterfallRows({ requestedUrl: `${ORIGIN}/map`, audits: {} }),
    ).toEqual([]);
  });
});

describe("initiators", () => {
  it("reads parents from the older critical request chains", () => {
    const parents = initiators({
      audits: {
        "critical-request-chains": {
          details: {
            chains: {
              a: {
                request: { url: "/a.js" },
                children: { b: { request: { url: "/b.js" }, children: {} } },
              },
            },
          },
        },
      },
    });

    expect(parents.get("/b.js")).toBe("/a.js");
    expect(parents.has("/a.js")).toBe(false);
  });

  it("reads parents from the network dependency tree insight", () => {
    const parents = initiators({
      audits: {
        "network-dependency-tree-insight": {
          details: {
            items: [
              {
                value: {
                  chains: {
                    a: {
                      url: "/a.js",
                      children: { b: { url: "/b.js", children: {} } },
                    },
                  },
                },
              },
            ],
          },
        },
      },
    });

    expect(parents.get("/b.js")).toBe("/a.js");
  });

  it("is empty when the report has neither audit", () => {
    expect(initiators({ audits: {} }).size).toBe(0);
  });

  it("fills the initiator of a row that the tree names and leaves the rest empty", () => {
    const rows = waterfallRows(
      report({
        "critical-request-chains": {
          details: {
            chains: {
              a: {
                request: { url: `${ORIGIN}/map` },
                children: {
                  b: {
                    request: { url: `${ORIGIN}/assets/js/elements-abc.js` },
                    children: {},
                  },
                },
              },
            },
          },
        },
      }),
    );

    expect(rows[1].initiator).toBe("/map");
    expect(rows[2].initiator).toBe("");
  });
});

describe("engineTiming", () => {
  it("says when the engine starts relative to the interface chunk", () => {
    expect(engineTiming(waterfallRows(report()))).toEqual({
      engineStart: 900,
      interfaceStart: 300,
      interfaceEnd: 700,
      engineAfterInterfaceEnd: 200,
    });
  });

  it("is undefined when either chunk is missing", () => {
    expect(engineTiming([])).toBeUndefined();
  });
});

describe("lcpElement", () => {
  it("reads the element and its phases from the LCP breakdown insight", () => {
    const element = lcpElement(
      report({
        "lcp-breakdown-insight": {
          details: {
            items: [
              {
                type: "table",
                items: [
                  { label: "Time to first byte", duration: 12.4 },
                  { label: "Element render delay", duration: 85.5 },
                ],
              },
              {
                type: "node",
                selector: "div.card > p",
                nodeLabel: "Welcome",
              },
            ],
          },
        },
      }),
    );

    expect(element).toEqual({
      time: 4322,
      selector: "div.card > p",
      label: "Welcome",
      phases: [
        { label: "Time to first byte", duration: 12 },
        { label: "Element render delay", duration: 86 },
      ],
    });
  });

  it("reads the older LCP element audit, whose phases are keyed by phase", () => {
    const element = lcpElement(
      report({
        "largest-contentful-paint-element": {
          details: {
            items: [
              {
                type: "table",
                items: [{ node: { type: "node", selector: "img.hero" } }],
              },
              {
                type: "table",
                items: [{ phase: "Load Delay", timing: 40.2 }],
              },
            ],
          },
        },
      }),
    );

    expect(element.selector).toBe("img.hero");
    expect(element.phases).toEqual([{ label: "Load Delay", duration: 40 }]);
  });

  it("keeps the time when the report names no element", () => {
    expect(lcpElement(report())).toEqual({
      time: 4322,
      selector: "",
      label: "",
      phases: [],
    });
  });
});

describe("main-thread cost", () => {
  it("lists the longest tasks first and caps the list", () => {
    const tasks = longestTasks(
      report({
        "long-tasks": {
          details: {
            items: [
              { url: "/a.js", startTime: 10, duration: 60 },
              { url: "/b.js", startTime: 90, duration: 300 },
              { url: "/c.js", startTime: 500, duration: 120 },
            ],
          },
        },
      }),
      2,
    );

    expect(tasks.map((task: { url: string }) => task.url)).toEqual([
      "/b.js",
      "/c.js",
    ]);
  });

  it("lists the scripts with the most CPU time first", () => {
    const scripts = longestScripts(
      report({
        "bootup-time": {
          details: {
            items: [
              { url: "/a.js", total: 50, scripting: 30, scriptParseCompile: 5 },
              {
                url: "/b.js",
                total: 400,
                scripting: 300,
                scriptParseCompile: 90,
              },
            ],
          },
        },
      }),
      1,
    );

    expect(scripts).toEqual([
      { url: "/b.js", total: 400, scripting: 300, scriptParseCompile: 90 },
    ]);
  });

  it("is empty without the audits", () => {
    expect(longestTasks(report(), 5)).toEqual([]);
    expect(longestScripts(report(), 5)).toEqual([]);
  });
});

describe("medianRun", () => {
  it("picks the run with the median LCP and ignores other pages", () => {
    const run = (path: string, lcp: number) => ({
      requestedUrl: `${ORIGIN}${path}`,
      audits: { "largest-contentful-paint": { numericValue: lcp } },
    });
    const runs = [
      run("/map", 9000),
      run("/", 100),
      run("/map", 3000),
      run("/map", 5000),
    ];

    expect(medianRun(runs, "/map")).toBe(runs[3]);
    expect(medianRun(runs, "/missing")).toBeUndefined();
  });

  it("skips a run that has no LCP, such as one that painted nothing", () => {
    const failed = { requestedUrl: `${ORIGIN}/map`, audits: {} };
    const ok = {
      requestedUrl: `${ORIGIN}/map`,
      audits: { "largest-contentful-paint": { numericValue: 3000 } },
    };

    expect(medianRun([failed, ok], "/map")).toBe(ok);
    expect(medianRun([failed], "/map")).toBeUndefined();
  });
});

describe("waterfallMarkdown", () => {
  it("writes the LCP, the engine timing, the requests and the main-thread cost", () => {
    const markdown = waterfallMarkdown(
      report({
        "lcp-breakdown-insight": {
          details: {
            items: [
              { type: "node", selector: "div.card > p", nodeLabel: "Hi" },
            ],
          },
        },
        "long-tasks": {
          details: { items: [{ url: "/b.js", startTime: 90, duration: 300 }] },
        },
        "bootup-time": {
          details: {
            items: [
              {
                url: "/b.js",
                total: 400,
                scripting: 300,
                scriptParseCompile: 90,
              },
            ],
          },
        },
      }),
    );

    expect(markdown).toContain("### Load waterfall: /map");
    expect(markdown).toContain("LCP: 4322 ms");
    expect(markdown).toContain("div.card > p");
    expect(markdown).toContain("engine chunk starts 200 ms after");
    expect(markdown).toContain("| 300 | 700 |");
    expect(markdown).toContain("/b.js");
  });

  it("says that the request times and the simulated LCP are on different scales", () => {
    expect(waterfallMarkdown(report())).toContain("different time scales");
  });

  it("escapes a pipe in a URL so the table keeps its columns", () => {
    expect(waterfallMarkdown(report())).toContain("a=1\\|2");
  });

  it("says how many requests it left out when the list is capped", () => {
    expect(waterfallMarkdown(report(), { maxRows: 2 })).toContain(
      "3 more requests not shown",
    );
  });

  it("says so when the report has no requests", () => {
    expect(
      waterfallMarkdown({ requestedUrl: `${ORIGIN}/map`, audits: {} }),
    ).toContain("No network requests in the report.");
  });
});
