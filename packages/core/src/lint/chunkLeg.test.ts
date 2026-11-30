// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  chunkPlan,
  heldProblems,
  interfaceChunk,
  isInterfaceChunkUrl,
  refusedProblems,
  servedProblems,
  splice,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/chunkLeg.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

describe("interfaceChunk", () => {
  it("finds the one chunk the private elements are fetched in", () => {
    expect(
      interfaceChunk([
        "index-AbC123.js",
        "elements-9xYz_1.js",
        "lit-element-Qw1.js",
      ]),
    ).toBe("elements-9xYz_1.js");
  });

  it("names the files it saw when there is no such chunk", () => {
    expect(() => interfaceChunk(["index-AbC123.js"])).toThrow(
      /no interface chunk.*index-AbC123\.js/,
    );
  });

  it("refuses to guess between two", () => {
    expect(() => interfaceChunk(["elements-a.js", "elements-b.js"])).toThrow(
      /more than one/,
    );
  });
});

describe("isInterfaceChunkUrl", () => {
  it("matches the chunk's address on the page's origin and nothing else", () => {
    const url = "http://127.0.0.1:1/assets/elements-9xYz_1.js";
    expect(isInterfaceChunkUrl(url, "elements-9xYz_1.js")).toBe(true);
    expect(isInterfaceChunkUrl(`${url}?v=1`, "elements-9xYz_1.js")).toBe(true);
    expect(
      isInterfaceChunkUrl(
        "http://127.0.0.1:1/assets/index-AbC123.js",
        "elements-9xYz_1.js",
      ),
    ).toBe(false);
  });

  it("says no to an address that is not one, as a message with no location has", () => {
    expect(isInterfaceChunkUrl("", "elements-9xYz_1.js")).toBe(false);
  });
});

describe("splice", () => {
  it("puts the server's markup inside the empty root", () => {
    expect(splice('<body><div id="root"></div></body>', "<p>x</p>")).toBe(
      '<body><div id="root"><p>x</p></div></body>',
    );
  });

  it("fails when the page has no empty root to fill", () => {
    expect(() => splice("<body></body>", "<p>x</p>")).toThrow(/empty root/);
  });
});

describe("chunkPlan", () => {
  it("runs for the packed packages, whether or not the file is there", () => {
    expect(chunkPlan({ published: null, hasElements: true })).toEqual({
      action: "run",
    });
    expect(chunkPlan({ published: null, hasElements: false })).toEqual({
      action: "run",
    });
  });

  it("runs for a published release that has the file", () => {
    expect(chunkPlan({ published: "0.3.0", hasElements: true })).toEqual({
      action: "run",
    });
  });

  it("skips, naming the version, for a published release that has no such file", () => {
    expect(chunkPlan({ published: "0.2.0", hasElements: false })).toEqual({
      action: "skip",
      line: "interface chunk in Chromium skipped: 0.2.0 fetches no part of its interface apart",
    });
  });
});

const SERVED = { hosts: 1, canvases: 1, notices: 0, skeletons: 1 };

describe("servedProblems", () => {
  it("passes one region, one canvas and the skeleton as sent", () => {
    expect(servedProblems(SERVED)).toEqual([]);
  });

  it("reports a map drawn twice", () => {
    expect(servedProblems({ ...SERVED, hosts: 2, canvases: 2 })).toEqual([
      "the page has 2 map regions, not one",
      "the page has 2 map canvases, not one",
    ]);
  });

  it("reports a failure notice and a skeleton that was lost or copied", () => {
    expect(servedProblems({ ...SERVED, notices: 1, skeletons: 0 })).toEqual([
      "the map showed a failure notice",
      "the page holds 0 copies of the server's skeleton, not one",
    ]);
  });
});

const HELD = {
  hostsWhileHeld: 0,
  noticesWhileHeld: 0,
  skeletonsWhileHeld: 1,
  hostsAfter: 1,
  canvasesAfter: 1,
};

describe("heldProblems", () => {
  it("passes an element that waited without a notice and then drew its map", () => {
    expect(heldProblems(HELD)).toEqual([]);
  });

  it("reports a region drawn before its file arrived", () => {
    expect(heldProblems({ ...HELD, hostsWhileHeld: 1 })).toEqual([
      "the element drew a map region while its interface file was held back",
    ]);
  });

  it("reports a notice shown for a file that was only held back", () => {
    expect(heldProblems({ ...HELD, noticesWhileHeld: 1 })).toEqual([
      "the element showed the failure notice while the interface file was only held back",
    ]);
  });

  it("reports a skeleton that went while the element waited", () => {
    expect(heldProblems({ ...HELD, skeletonsWhileHeld: 0 })).toEqual([
      "the page holds 0 copies of the server's skeleton, not one",
    ]);
  });

  it("reports no map, or two, after the file arrived", () => {
    expect(heldProblems({ ...HELD, hostsAfter: 0, canvasesAfter: 0 })).toEqual([
      "the page has 0 map regions after the file arrived, not one",
      "the page has 0 map canvases after the file arrived, not one",
    ]);
  });
});

const REFUSED = {
  notices: 1,
  canvases: 0,
  skeletons: 1,
  errors: ["interface-load-failed"],
};

describe("refusedProblems", () => {
  it("passes a notice in the map's place, with the host told once", () => {
    expect(refusedProblems(REFUSED)).toEqual([]);
  });

  it("reports a missing notice, a map drawn beside it and a lost skeleton", () => {
    expect(
      refusedProblems({ ...REFUSED, notices: 0, canvases: 1, skeletons: 2 }),
    ).toEqual([
      "the page has 0 failure notices, not one",
      "a map was drawn beside the failure notice",
      "the page holds 2 copies of the server's skeleton, not one",
    ]);
  });

  it("reports an error sent twice, with another reason, or not at all", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        errors: ["interface-load-failed", "interface-load-failed"],
      }),
    ).toEqual([
      "mapcairn-error reported interface-load-failed, interface-load-failed, not interface-load-failed once",
    ]);
    expect(refusedProblems({ ...REFUSED, errors: ["load-failed"] })).toEqual([
      "mapcairn-error reported load-failed, not interface-load-failed once",
    ]);
    expect(refusedProblems({ ...REFUSED, errors: [] })).toEqual([
      "mapcairn-error reported nothing, not interface-load-failed once",
    ]);
  });
});

describe("the interface chunk leg's page and its place in the check", () => {
  const check = readFileSync(
    path.join(REPO, "scripts/release/consumerCheck.mjs"),
    "utf8",
  );
  const page = readFileSync(
    path.join(REPO, "scripts/release/consumer-chunk/main.ts"),
    "utf8",
  );

  it("runs in the umbrella app, given whether the packages are published", () => {
    expect(check).toMatch(
      /\.\.\.checkQuickstart\(app, prefix\),\s*\.\.\.checkInterfaceChunk\(app, prefix, published\)/,
    );
    expect(check).toMatch(
      /function checkInterfaceChunk\(app, prefix, published\)/,
    );
  });

  it("draws the element from the umbrella, takes the worker from Vite's own import and reports each mapcairn-error", () => {
    expect(page).toContain('from "@mapcairn/sdk"');
    expect(page).toContain("defineMapCairnElement()");
    expect(page).toContain("maplibre-gl-worker.mjs?worker&url");
    expect(page).toContain('addEventListener("mapcairn-error"');
  });
});
