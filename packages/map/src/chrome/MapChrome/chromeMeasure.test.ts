// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { measure, type SlotName } from "./chromeMeasure";

const root = document.createElement("div");
document.body.append(root);

afterEach(() => {
  document.documentElement.style.fontSize = "";
  root.replaceChildren();
});

function measured(slots: ReadonlyMap<SlotName, HTMLElement> = new Map()) {
  return measure(root, slots, 0);
}

describe("the text size the chrome measures", () => {
  it("reads 1rem from the page's root font size", () => {
    document.documentElement.style.fontSize = "32px";
    expect(measured().remPx).toBe(32);
  });

  it("falls back to 16 px where the root size is not a positive number", () => {
    document.documentElement.style.fontSize = "0px";
    expect(measured().remPx).toBe(16);
    document.documentElement.style.fontSize = "";
    expect(measured().remPx).toBe(16);
  });
});

describe("whether the map key is minimised", () => {
  it("is false without a key and while the key is open", () => {
    expect(measured().mapKeyMinimised).toBe(false);
    const slot = document.createElement("div");
    slot.innerHTML = '<section data-minimised="false"></section>';
    expect(measured(new Map([["map-key", slot]])).mapKeyMinimised).toBe(false);
  });

  it("is true while the key's panel says it is minimised", () => {
    const slot = document.createElement("div");
    slot.innerHTML = '<section data-minimised="true"></section>';
    expect(measured(new Map([["map-key", slot]])).mapKeyMinimised).toBe(true);
  });
});

describe("how far down the search slot reaches", () => {
  /** A slot with a pill 48 px high at 12 px, and results that hang from it down to `resultsBottom`. */
  function slotWithResults(resultsBottom: number, hidden = false) {
    const slot = document.createElement("div");
    slot.innerHTML = `<div data-chrome="search-results"${hidden ? " hidden" : ""}></div>`;
    root.append(slot);
    Object.defineProperty(slot, "offsetTop", { value: 12 });
    Object.defineProperty(slot, "offsetHeight", { value: 48 });
    const results = slot.firstElementChild as HTMLElement;
    // The chrome starts 100 px down the page.
    results.getBoundingClientRect = () =>
      ({ bottom: resultsBottom + 100 }) as DOMRect;
    root.getBoundingClientRect = () =>
      ({ top: 100, width: 320, height: 568 }) as DOMRect;
    return new Map<SlotName, HTMLElement>([["top-start", slot]]);
  }

  it("is the bottom of the pill with no results", () => {
    const slots = slotWithResults(240, true);
    expect(measured(slots).searchBottom).toBe(60);
    expect(measured(slots).topStartBottom).toBe(60);
  });

  it("counts the results that hang from the pill and take no room", () => {
    const slots = slotWithResults(240);
    expect(measured(slots).searchBottom).toBe(240);
    expect(measured(slots).topStartBottom).toBe(240);
  });
});
