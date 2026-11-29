// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { destroyMounted, harness } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";

afterEach(destroyMounted);

let counter = 0;

/** An element of `map`'s own definition on fake services. */
function drawnElement() {
  counter += 1;
  const name = `test-show-result-${counter}`;
  defineMapCairnElement(name);
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.services = createFakeServices({
    createMapAdapter: harness().dependencies.createMapAdapter,
  });
  return element;
}

const CENTRE = { lat: -33.9, lng: 18.4 };

describe("showResult on the element", () => {
  it("shows the result through the map it draws", async () => {
    const element = drawnElement();
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());

    element.showResult({ centre: CENTRE });

    await vi.waitFor(() => expect(element.map?.getView().zoom).toBe(14));
    expect(element.map?.getView().center).toEqual(CENTRE);
  });

  it("does nothing while it has no map", () => {
    expect(() => drawnElement().showResult({ centre: CENTRE })).not.toThrow();
  });

  it("sends mapcairn-error, and does not throw, for a centre that is not a position", async () => {
    const element = drawnElement();
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() =>
      element.showResult({ centre: { lat: 91, lng: 0 } }),
    ).not.toThrow();

    expect(errors).toHaveBeenCalledTimes(1);
  });
});
