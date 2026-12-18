// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** The layers a map is given are checked against what its adapter fills in a tile URL. */
import {
  FakeMapAdapter,
  type LayerDefinition,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { afterEach, describe, expect, it } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  mountOn,
} from "./elementTestHarness";
import { MapCairnError } from "./MapCairnError";

afterEach(destroyMounted);

/** A fake whose engine fills one more name than the plain fake's. */
class TintedAdapter extends FakeMapAdapter {
  override readonly urlPlaceholders: readonly string[] = [
    "z",
    "x",
    "y",
    "tint",
  ];
}

const withTint: LayerDefinition = {
  ...SAMPLE_TILE_LAYER,
  source: {
    ...SAMPLE_TILE_LAYER.source,
    tiles: "https://tiles.test/{z}/{x}/{y}/{tint}.png",
  },
} as LayerDefinition;

function tinted() {
  return harness((onCreate) => () => {
    const adapter = new TintedAdapter();
    onCreate(adapter);
    return adapter;
  });
}

describe("layers checked against the adapter's tile placeholders", () => {
  it("accepts a placeholder its adapter declares, and builds the one adapter the map draws with", async () => {
    const tools = tinted();
    const handle = mountOn(container(), tools, {
      layers: [withTint],
      tools: ["layers"],
    });
    await drawn(handle);
    expect(tools.adapters).toHaveLength(1);
  });

  it("refuses the same layer for an adapter that does not declare it", () => {
    const attempt = () =>
      mountOn(container(), harness(), {
        layers: [withTint],
        tools: ["layers"],
      });
    expect(attempt).toThrow(MapCairnError);
    expect(attempt).toThrow("{tint} has no control or variable");
  });

  it("lets go of the adapter it asked when the layers are refused", () => {
    const tools = harness();
    expect(() =>
      mountOn(container(), tools, { layers: [withTint], tools: ["layers"] }),
    ).toThrow(MapCairnError);
    expect(tools.adapters[0]?.destroyed).toBe(true);
  });

  it("lets go of the adapter it asked when the services cannot be built", () => {
    const tools = harness();
    const broken = new Error("services refused");
    expect(() =>
      mount(
        container(),
        { layers: [SAMPLE_TILE_LAYER], tools: ["layers"] },
        {
          ...tools.dependencies,
          decorateServices: () => {
            throw broken;
          },
        },
      ),
    ).toThrow(broken);
    expect(tools.adapters[0]?.destroyed).toBe(true);
  });
});
