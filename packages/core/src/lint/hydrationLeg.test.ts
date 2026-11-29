// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  heldProblems,
  hydrationPlan,
  INTERFACE_NOTICE_FOCUS,
  interfaceChunk,
  isInterfaceChunkUrl,
  refusedProblems,
  servedProblems,
  splice,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/hydrationLeg.mjs";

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

describe("hydrationPlan", () => {
  it("runs for the packed packages, whether or not the file is there", () => {
    expect(hydrationPlan({ published: null, hasElements: true })).toEqual({
      action: "run",
    });
    expect(hydrationPlan({ published: null, hasElements: false })).toEqual({
      action: "run",
    });
  });

  it("runs for a published release that has the file", () => {
    expect(hydrationPlan({ published: "0.3.0", hasElements: true })).toEqual({
      action: "run",
    });
  });

  it("skips, naming the version, for a published release that has no such file", () => {
    expect(hydrationPlan({ published: "0.2.0", hasElements: false })).toEqual({
      action: "skip",
      line: "hydration in Chromium skipped: 0.2.0 fetches no part of its interface apart",
    });
  });
});

const SERVED = { hosts: 1, canvases: 1, groups: 1, sameRegion: true };

describe("servedProblems", () => {
  it("reports a region that the browser replaced with its own", () => {
    expect(servedProblems({ ...SERVED, sameRegion: false })).toEqual([
      "the server's map region was replaced during hydration",
    ]);
  });

  it("passes one region, one canvas and one control", () => {
    expect(servedProblems(SERVED)).toEqual([]);
  });

  it("reports a control that never came", () => {
    expect(servedProblems({ ...SERVED, groups: 0 })).toEqual([
      "the segmented control was drawn 0 times after the interface file arrived, not once",
    ]);
  });

  it("reports a map drawn twice, as a failed hydration leaves", () => {
    expect(servedProblems({ ...SERVED, hosts: 2, canvases: 2 })).toEqual([
      "the page has 2 map regions, not one",
      "the page has 2 map canvases, not one",
    ]);
  });
});

const HELD = {
  groupsWhileHeld: 0,
  canvasesWhileHeld: 1,
  failedWhileHeld: false,
  groupsAfter: 1,
  canvasesAfter: 1,
  sameRegion: true,
};

describe("heldProblems", () => {
  it("passes a map that stayed and a control that came", () => {
    expect(heldProblems(HELD)).toEqual([]);
  });

  it("reports a control drawn before its file arrived", () => {
    expect(heldProblems({ ...HELD, groupsWhileHeld: 1 })).toEqual([
      "the segmented control was drawn while its file was held back",
    ]);
  });

  it("reports a map that waited, or was given up on", () => {
    expect(
      heldProblems({ ...HELD, canvasesWhileHeld: 0, failedWhileHeld: true }),
    ).toEqual([
      "the map was not drawn while the interface file was held back",
      "the view showed the failure notice while the interface file was only held back",
    ]);
  });

  it("reports a map that was replaced when the file arrived", () => {
    expect(heldProblems({ ...HELD, sameRegion: false })).toEqual([
      "the map region was replaced when the interface file arrived",
    ]);
  });

  it("reports a map lost when the file arrived", () => {
    expect(heldProblems({ ...HELD, canvasesAfter: 0 })).toEqual([
      "the page has 0 map canvases after the file arrived, not one",
    ]);
  });

  it("reports no control after the file arrived", () => {
    expect(heldProblems({ ...HELD, groupsAfter: 0 })).toEqual([
      "the segmented control was drawn 0 times after the interface file arrived, not once",
    ]);
  });
});

const REFUSED = {
  focusWasInside: true,
  notices: 1,
  canvases: 0,
  groups: 0,
  focusOnNotice: true,
  focusStayed: false,
  engineErrors: ["interface-load-failed"],
};

describe("refusedProblems", () => {
  it("passes a notice that took the focus its view had", () => {
    expect(refusedProblems(REFUSED)).toEqual([]);
  });

  it("passes a notice that left focus elsewhere alone", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        focusWasInside: false,
        focusOnNotice: false,
        focusStayed: true,
      }),
    ).toEqual([]);
  });

  it("reports a missing notice, a map left drawn and a control left in", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        notices: 0,
        canvases: 1,
        groups: 1,
      }),
    ).toEqual([
      "the page has 0 failure notices, not one",
      "a map was left drawn beside the failure notice",
      "a segmented control was left beside the failure notice",
    ]);
  });

  it("reports focus lost with the view", () => {
    expect(refusedProblems({ ...REFUSED, focusOnNotice: false })).toEqual([
      INTERFACE_NOTICE_FOCUS.taken,
    ]);
  });

  it("reports focus pulled from elsewhere onto the notice", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        focusWasInside: false,
        focusOnNotice: true,
        focusStayed: false,
      }),
    ).toEqual([INTERFACE_NOTICE_FOCUS.kept]);
  });

  it("reports focus lost from elsewhere when nothing has it", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        focusWasInside: false,
        focusOnNotice: false,
        focusStayed: false,
      }),
    ).toEqual([INTERFACE_NOTICE_FOCUS.kept]);
  });

  it("reports an error reported twice or with another reason", () => {
    expect(
      refusedProblems({
        ...REFUSED,
        engineErrors: ["interface-load-failed", "interface-load-failed"],
      }),
    ).toEqual([
      "onEngineError reported interface-load-failed, interface-load-failed, not interface-load-failed once",
    ]);
    expect(
      refusedProblems({ ...REFUSED, engineErrors: ["load-failed"] }),
    ).toEqual([
      "onEngineError reported load-failed, not interface-load-failed once",
    ]);
  });
});
