// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { runFeatureSelectionContract } from "../contracts/featureSelection.contract";
import { DEFAULT_SELECTION_LIMIT } from "../ports/selection";
import { createMemoryFeatureSelection } from "./memoryFeatureSelection";

runFeatureSelectionContract("createMemoryFeatureSelection", ({ limit }) => ({
  selection: createMemoryFeatureSelection({ limit }),
  controls: {},
}));

describe("createMemoryFeatureSelection", () => {
  it("holds 200 references unless told otherwise", () => {
    expect(DEFAULT_SELECTION_LIMIT).toBe(200);
    expect(createMemoryFeatureSelection().limit).toBe(DEFAULT_SELECTION_LIMIT);
    expect(createMemoryFeatureSelection({ limit: 5 }).limit).toBe(5);
  });

  it("holds nothing when its limit is zero", () => {
    const selection = createMemoryFeatureSelection({ limit: 0 });
    selection.add([{ layerId: "a", featureId: "1" }]);
    expect(selection.getState()).toEqual([]);
  });

  it("refuses a limit that is not a whole number of at least zero", () => {
    for (const limit of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => createMemoryFeatureSelection({ limit })).toThrow(RangeError);
    }
  });

  it("keeps only the two ids of a reference it is given", () => {
    const selection = createMemoryFeatureSelection();
    const tap = {
      layerId: "a",
      featureId: "1",
      hits: [{ layerId: "a", featureId: "1" }],
    };
    selection.add([tap]);
    expect(selection.getState()).toStrictEqual([
      { layerId: "a", featureId: "1" },
    ]);
  });

  it("offers only the members of the port, so nothing can change the set past its limit", () => {
    expect(Object.keys(createMemoryFeatureSelection()).sort()).toEqual([
      "add",
      "clear",
      "getState",
      "limit",
      "remove",
      "replace",
      "subscribe",
    ]);
  });

  it("is frozen, and every member works when taken off it", () => {
    const selection = createMemoryFeatureSelection({ limit: 2 });
    expect(Object.isFrozen(selection)).toBe(true);
    const { add, remove, replace, clear, getState } = selection;
    add([{ layerId: "a", featureId: "1" }]);
    replace([
      { layerId: "a", featureId: "2" },
      { layerId: "a", featureId: "3" },
    ]);
    remove([{ layerId: "a", featureId: "2" }]);
    expect(getState()).toEqual([{ layerId: "a", featureId: "3" }]);
    clear();
    expect(getState()).toEqual([]);
  });
});
