// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { focusEnd, loopFocus, tabbableIn } from "./sheetFocus";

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

describe("loopFocus", () => {
  it("wraps Tab from the last control to the first", () => {
    const container = sheet(BUTTONS);
    container.querySelector<HTMLElement>("#e")?.focus();
    expect(loopFocus(container, false)).toBe(true);
    expect(document.activeElement?.id).toBe("a");
  });

  it("wraps Shift+Tab from the first control, or from outside the list, to the last", () => {
    const container = sheet(`<h2 id="h" tabindex="-1">T</h2>${BUTTONS}`);
    container.querySelector<HTMLElement>("#a")?.focus();
    expect(loopFocus(container, true)).toBe(true);
    expect(document.activeElement?.id).toBe("e");
    container.querySelector<HTMLElement>("#h")?.focus();
    expect(loopFocus(container, true)).toBe(true);
    expect(document.activeElement?.id).toBe("e");
  });

  it("wraps Tab from a node that is not in the list to the first", () => {
    const container = sheet(`<h2 id="h" tabindex="-1">T</h2>${BUTTONS}`);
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
