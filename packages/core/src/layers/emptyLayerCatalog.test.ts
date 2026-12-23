// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { runLayerCatalogContract } from "../contracts/layerCatalog.contract";
import { emptyLayerCatalog } from "./emptyLayerCatalog";

runLayerCatalogContract("emptyLayerCatalog", () => ({
  catalog: emptyLayerCatalog,
  controls: { layers: [], settle: () => Promise.resolve() },
}));

describe("emptyLayerCatalog", () => {
  it("is ready with no layers, so the Layers section stays hidden", () => {
    expect(emptyLayerCatalog.getState()).toEqual({
      status: "ready",
      layers: [],
      skipped: [],
      refresh: "idle",
    });
  });

  it("is frozen, so a caller cannot add a layer to it", () => {
    const state = emptyLayerCatalog.getState();
    expect(Object.isFrozen(state)).toBe(true);
    expect(state.status === "ready" && Object.isFrozen(state.layers)).toBe(
      true,
    );
  });
});
