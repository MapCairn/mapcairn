// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapCairnMapElement } from "@mapcairn/map";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExampleApp } from "./ExampleApp";

vi.spyOn(console, "warn").mockImplementation(() => undefined);

afterEach(cleanup);

/** The element inside one map's wrapper. */
function elementOf(testId: string): MapCairnMapElement {
  const found = screen.getByTestId(testId).querySelector("mapcairn-map");
  if (!found) {
    throw new Error(`There is no map in ${testId}.`);
  }
  return found as MapCairnMapElement;
}

describe("ExampleApp feature selection", () => {
  it("gives both maps the fakes' store of selected features, so a host can read the set", () => {
    render(<ExampleApp />);
    const selection = elementOf("map-pine").services?.selection;

    expect(selection?.limit).toBe(200);
    expect(selection?.getState()).toEqual([]);
    expect(elementOf("map-heather").services?.selection).toBe(selection);
  });
});
