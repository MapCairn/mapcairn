// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { mockRect } from "../MapChrome/chromeTestHarness";
import {
  CUE_FOCUS_MARGIN_PX,
  FOCUS_MARGIN_PX,
  focusEnd,
  loopFocus,
  scrollIntoSight,
  tabbableIn,
} from "./sheetFocus";

function sheet(markup: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = markup;
  document.body.append(container);
  return container;
}

const BUTTONS =
  '<button id="a">A</button><button id="b" disabled>B</button><a id="c" href="#">C</a><input id="d"><button id="e">E</button>';

afterEach(() => {
  document.body.replaceChildren();
});

describe("tabbableIn", () => {
  it("lists what Tab reaches, in order, without disabled controls", () => {
    const container = sheet(BUTTONS);
    expect(tabbableIn(container).map(({ id }) => id)).toEqual([
      "a",
      "c",
      "d",
      "e",
    ]);
  });

  it("takes a tabindex of zero, and leaves out -1 and the focus sentinels", () => {
    const container = sheet(
      '<span id="s" tabindex="0" data-focus-sentinel="start"></span><h2 id="h" tabindex="-1">T</h2><div id="z" tabindex="0"></div><button id="a">A</button>',
    );
    expect(tabbableIn(container).map(({ id }) => id)).toEqual(["z", "a"]);
  });
});

describe("tabbableIn with a disclosure", () => {
  it("lists the summary, and what is inside only while it is open", () => {
    const inside =
      '<summary id="s">More</summary><button id="in">In</button><details open><summary id="n">N</summary></details>';
    const closed = sheet(`<details>${inside}</details>`);
    expect(tabbableIn(closed).map(({ id }) => id)).toEqual(["s"]);
    const open = sheet(`<details open>${inside}</details>`);
    expect(tabbableIn(open).map(({ id }) => id)).toEqual(["s", "in", "n"]);
  });

  it("leaves out the summary of one inside a closed one", () => {
    const nested = sheet(
      '<details><summary id="o">O</summary><details><summary id="i">I</summary></details></details>',
    );
    expect(tabbableIn(nested).map(({ id }) => id)).toEqual(["o"]);
  });
});

describe("loopFocus", () => {
  it("leaves Tab from a summary in the middle to the browser", () => {
    const container = sheet(
      '<button id="a">A</button><details><summary id="s">More</summary></details><button id="b">B</button>',
    );
    container.querySelector<HTMLElement>("#s")?.focus();
    expect(loopFocus(container, false)).toBe(false);
    expect(loopFocus(container, true)).toBe(false);
  });

  it("leaves Tab from a heading that took script focus to the browser, while a control follows it that way", () => {
    const container = sheet(
      '<button id="a">A</button><h2 id="h" tabindex="-1">T</h2><button id="b">B</button>',
    );
    container.querySelector<HTMLElement>("#h")?.focus();
    expect(loopFocus(container, false)).toBe(false);
    expect(loopFocus(container, true)).toBe(false);
    expect(document.activeElement?.id).toBe("h");
  });

  it("wraps Tab from the last control to the first", () => {
    const container = sheet(BUTTONS);
    container.querySelector<HTMLElement>("#e")?.focus();
    expect(loopFocus(container, false)).toBe(true);
    expect(document.activeElement?.id).toBe("a");
  });

  it("wraps Shift+Tab from the first control, or from a node before it, to the last", () => {
    const container = sheet(`<h2 id="h" tabindex="-1">T</h2>${BUTTONS}`);
    container.querySelector<HTMLElement>("#a")?.focus();
    expect(loopFocus(container, true)).toBe(true);
    expect(document.activeElement?.id).toBe("e");
    container.querySelector<HTMLElement>("#h")?.focus();
    expect(loopFocus(container, true)).toBe(true);
    expect(document.activeElement?.id).toBe("e");
  });

  it("wraps Tab from a node after the last control to the first", () => {
    const container = sheet(`${BUTTONS}<h2 id="h" tabindex="-1">T</h2>`);
    container.querySelector<HTMLElement>("#h")?.focus();
    expect(loopFocus(container, false)).toBe(true);
    expect(document.activeElement?.id).toBe("a");
  });

  it("leaves Tab inside the range to the browser", () => {
    const container = sheet(BUTTONS);
    container.querySelector<HTMLElement>("#c")?.focus();
    expect(loopFocus(container, false)).toBe(false);
    expect(loopFocus(container, true)).toBe(false);
    expect(document.activeElement?.id).toBe("c");
  });

  it("does nothing when nothing can take focus", () => {
    const container = sheet("<p>none</p>");
    expect(loopFocus(container, false)).toBe(false);
    expect(loopFocus(container, true)).toBe(false);
  });
});

describe("focusEnd", () => {
  it("focuses the first or the last control", () => {
    const container = sheet(BUTTONS);
    focusEnd(container, "last");
    expect(document.activeElement?.id).toBe("e");
    focusEnd(container, "first");
    expect(document.activeElement?.id).toBe("a");
  });

  it("does nothing without a container or without controls", () => {
    expect(() => focusEnd(null, "first")).not.toThrow();
    const container = sheet("<p>none</p>");
    focusEnd(container, "last");
    expect(document.activeElement).toBe(document.body);
  });
});

describe("scrollIntoSight", () => {
  /** A scroller 400 px tall from the top, 150 px of its foot off screen, with a control at `top`. */
  function scrollerWith(top: number, height = 40) {
    const scroller = document.createElement("div");
    const control = document.createElement("button");
    scroller.append(control);
    document.body.append(scroller);
    mockRect(scroller, { left: 0, top: 0, width: 300, height: 400 });
    mockRect(control, { left: 0, top, width: 100, height });
    return { scroller, control };
  }

  it("scrolls a control that lies under the part off screen up into the visible part", () => {
    const { scroller, control } = scrollerWith(330);
    scrollIntoSight(scroller, control, 150);
    // The visible part ends at 250; the control's foot at 370 comes up to it, less the margin.
    expect(scroller.scrollTop).toBe(370 - (250 - FOCUS_MARGIN_PX));
  });

  it("stops a control above the cue's room while the sheet's cue shows", () => {
    const { scroller, control } = scrollerWith(330);
    scroller.dataset.scrollMore = "below";
    scrollIntoSight(scroller, control, 150);
    expect(scroller.scrollTop).toBe(370 - (250 - CUE_FOCUS_MARGIN_PX));
    expect(CUE_FOCUS_MARGIN_PX).toBeGreaterThan(FOCUS_MARGIN_PX);
  });

  it("leaves a control that is in the visible part where it is", () => {
    const { scroller, control } = scrollerWith(100);
    scrollIntoSight(scroller, control, 150);
    expect(scroller.scrollTop).toBe(0);
  });

  it("leaves everything as it is when nothing is off screen, even for a control by the foot", () => {
    const { scroller, control } = scrollerWith(355);
    // The control's foot at 395 is within the margin of the scroller's at 400.
    scrollIntoSight(scroller, control, 0);
    expect(scroller.scrollTop).toBe(0);
  });

  it("keeps clear of a soft keyboard, which shortens what a person can see", () => {
    const { scroller, control } = scrollerWith(250);
    // The visible foot is at 300 (the keyboard's top), the control's at 290.
    scrollIntoSight(scroller, control, 0, 300);
    expect(scroller.scrollTop).toBe(290 - (300 - FOCUS_MARGIN_PX));
  });

  it("uses whichever foot is higher, the sheet's or the keyboard's", () => {
    const { scroller, control } = scrollerWith(330);
    scrollIntoSight(scroller, control, 150, 380);
    expect(scroller.scrollTop).toBe(370 - (250 - FOCUS_MARGIN_PX));
  });

  it("does not scroll a control that begins above the scroller's top", () => {
    const { scroller, control } = scrollerWith(-50, 500);
    scrollIntoSight(scroller, control, 150);
    expect(scroller.scrollTop).toBe(0);
  });

  it("never scrolls a control that is taller than the visible part past the top of the scroller", () => {
    const { scroller, control } = scrollerWith(20, 380);
    scrollIntoSight(scroller, control, 150);
    expect(scroller.scrollTop).toBe(20);
  });
});
