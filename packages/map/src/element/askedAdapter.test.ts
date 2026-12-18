// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createAskedAdapter } from "./askedAdapter";

function setup() {
  const built: FakeMapAdapter[] = [];
  const factory = () => {
    const adapter = new FakeMapAdapter();
    built.push(adapter);
    return adapter;
  };
  return { built, asked: createAskedAdapter(factory), factory };
}

describe("createAskedAdapter", () => {
  it("builds one adapter to answer the placeholders, however often it is asked", () => {
    const { built, asked } = setup();
    expect(asked.urlPlaceholders()).toEqual(["z", "x", "y"]);
    asked.urlPlaceholders();
    expect(built).toHaveLength(1);
  });

  it("hands the adapter it built to the first map that wants one, and builds the next", () => {
    const { built, asked, factory } = setup();
    asked.urlPlaceholders();
    expect(asked.next(factory)).toBe(built[0]);
    expect(asked.next(factory)).toBe(built[1]);
    expect(built).toHaveLength(2);
  });

  it("builds with the factory it is given when nobody asked first", () => {
    const { built, asked, factory } = setup();
    expect(asked.next(factory)).toBe(built[0]);
    expect(built).toHaveLength(1);
  });

  it("lets go of an adapter nobody took", () => {
    const { built, asked } = setup();
    asked.urlPlaceholders();
    asked.dispose();
    expect(built[0]?.destroyed).toBe(true);
  });

  it("does not let go of an adapter a map took", () => {
    const { built, asked, factory } = setup();
    asked.urlPlaceholders();
    asked.next(factory);
    asked.dispose();
    expect(built[0]?.destroyed).toBe(false);
  });
});
