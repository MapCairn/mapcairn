// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type FeedLayerDefinition,
  type LayerDefinition,
  type LayerFeature,
  type PointStyle,
  SAMPLE_FEED_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  choicesOf,
  creditsOf,
  featuresFor,
  layerStates,
  selectedOf,
  sortFeatures,
  stillOff,
  turnedOffOf,
  urlValueOf,
} from "./dataLayersView";
import type { DataLayerState, LayersViewState } from "./layerTypes";

const ENGLISH = new Intl.Collator("en");
const NOW = Date.UTC(2026, 10, 9, 12);

/** A feed layer whose list offers the given sorts. */
function sortedBy(
  ...sorts: FeedLayerDefinition<PointStyle>["list"]["sorts"]
): FeedLayerDefinition<PointStyle> {
  return { ...SAMPLE_FEED_LAYER, list: { ...SAMPLE_FEED_LAYER.list, sorts } };
}

function item(id: string, fields: LayerFeature["fields"]): LayerFeature {
  return { ...samplePoint(id), fields };
}

function ids(features: readonly LayerFeature[]): string[] {
  return features.map((feature) => feature.id);
}

describe("sortFeatures", () => {
  const BY_SIZE = sortedBy({
    id: "size",
    label: "Size",
    field: "size",
    direction: "asc",
  });
  const BY_SIZE_DESC = sortedBy({
    id: "size",
    label: "Size",
    field: "size",
    direction: "desc",
  });

  it("orders numbers by value, not as text", () => {
    const features = [
      item("ten", { size: 10 }),
      item("two", { size: 2 }),
      item("one", { size: 1 }),
    ];
    expect(ids(sortFeatures(BY_SIZE, features, "size", ENGLISH))).toEqual([
      "one",
      "two",
      "ten",
    ]);
  });

  it("reverses a descending sort", () => {
    const features = [item("a", { size: 1 }), item("b", { size: 3 })];
    expect(ids(sortFeatures(BY_SIZE_DESC, features, "size", ENGLISH))).toEqual([
      "b",
      "a",
    ]);
  });

  it("keeps a feature with no value last, whichever way the list runs", () => {
    const features = [
      item("none", {}),
      item("low", { size: 1 }),
      item("high", { size: 5 }),
    ];
    expect(ids(sortFeatures(BY_SIZE, features, "size", ENGLISH))).toEqual([
      "low",
      "high",
      "none",
    ]);
    expect(ids(sortFeatures(BY_SIZE_DESC, features, "size", ENGLISH))).toEqual([
      "high",
      "low",
      "none",
    ]);
  });

  it("keeps the order of two features that both have no value", () => {
    const features = [item("x", {}), item("y", {})];
    expect(ids(sortFeatures(BY_SIZE, features, "size", ENGLISH))).toEqual([
      "x",
      "y",
    ]);
  });

  it("orders readable times by the moment they name", () => {
    const sorted = sortFeatures(
      sortedBy({ id: "when", label: "When", field: "from", direction: "asc" }),
      [
        item("later", { from: "2026-11-09T10:00:00Z" }),
        item("earlier", { from: "2026-11-02T23:00:00Z" }),
      ],
      "when",
      ENGLISH,
    );
    expect(ids(sorted)).toEqual(["earlier", "later"]);
  });

  it("orders text with the collator it is given, not by character code", () => {
    const features = [
      item("b", { name: "Zebra" }),
      item("a", { name: "apple" }),
    ];
    const byName = sortedBy({
      id: "name",
      label: "Name",
      field: "name",
      direction: "asc",
    });
    expect(ids(sortFeatures(byName, features, "name", ENGLISH))).toEqual([
      "a",
      "b",
    ]);
    const reverse = {
      compare: (left: string, right: string) => right.localeCompare(left),
    };
    expect(
      ids(sortFeatures(byName, features, "name", reverse as Intl.Collator)),
    ).toEqual(["b", "a"]);
  });

  it("keeps a boolean, which does not sort, last whichever way the list runs", () => {
    const features = [item("flag", { size: true }), item("n", { size: 1 })];
    expect(ids(sortFeatures(BY_SIZE, features, "size", ENGLISH))).toEqual([
      "n",
      "flag",
    ]);
    expect(ids(sortFeatures(BY_SIZE_DESC, features, "size", ENGLISH))).toEqual([
      "n",
      "flag",
    ]);
  });

  it("falls back to the first sort for an id the layer does not have", () => {
    const features = [item("b", { size: 2 }), item("a", { size: 1 })];
    expect(ids(sortFeatures(BY_SIZE, features, "other", ENGLISH))).toEqual([
      "a",
      "b",
    ]);
  });

  it("leaves a list with no sorts, and a layer that is not a feed, as it is", () => {
    const features = [item("b", { size: 2 }), item("a", { size: 1 })];
    expect(sortFeatures(sortedBy(), features, "", ENGLISH)).toBe(features);
    expect(sortFeatures(SAMPLE_TILE_LAYER, features, "", ENGLISH)).toBe(
      features,
    );
  });

  it("does not change the array it is given", () => {
    const features = [item("b", { size: 2 }), item("a", { size: 1 })];
    sortFeatures(BY_SIZE, features, "size", ENGLISH);
    expect(ids(features)).toEqual(["b", "a"]);
  });
});

describe("layerStates", () => {
  function state(overrides: Partial<LayersViewState> = {}): LayersViewState {
    return {
      enabled: [],
      controls: {},
      sorts: {},
      results: {},
      view: null,
      tilesUnavailable: {},
      tilesSlow: {},
      tilesWrongFormat: {},
      ...overrides,
    };
  }
  const states = (
    definitions: readonly LayerDefinition[],
    overrides: Partial<LayersViewState> = {},
  ): DataLayerState[] => layerStates(definitions, state(overrides), ENGLISH);

  it("shows a layer that is off as off, with no features and no controls", () => {
    const [off] = states([SAMPLE_FEED_LAYER], {
      results: {
        [SAMPLE_FEED_LAYER.id]: {
          status: { kind: "loading" },
          features: [samplePoint("a")],
        },
      },
    });
    expect(off).toMatchObject({
      enabled: false,
      status: { kind: "off" },
      features: [],
      controls: {},
    });
  });

  it("shows a feed that is on and not yet answered as loading", () => {
    const [loading] = states([SAMPLE_FEED_LAYER], {
      enabled: [SAMPLE_FEED_LAYER.id],
    });
    expect(loading?.status).toEqual({ kind: "loading" });
  });

  it("shows what a feed has loaded, in the sorted order", () => {
    const features = [samplePoint("a"), samplePoint("b")];
    const [loaded] = states([SAMPLE_FEED_LAYER], {
      enabled: [SAMPLE_FEED_LAYER.id],
      results: {
        [SAMPLE_FEED_LAYER.id]: {
          status: { kind: "ready", count: 2, updatedAt: NOW },
          features,
        },
      },
      controls: { [SAMPLE_FEED_LAYER.id]: { window: "hour" } },
    });
    expect(loaded?.features).toBe(features);
    expect(loaded?.status.kind).toBe("ready");
    expect(loaded?.controls).toEqual({ window: "hour" });
  });

  it("names the first sort when none is chosen, and the chosen one when it is", () => {
    const layer = sortedBy(
      { id: "a", label: "A", field: "n", direction: "asc" },
      { id: "b", label: "B", field: "n", direction: "desc" },
    );
    expect(states([layer])[0]?.sortId).toBe("a");
    expect(states([layer], { sorts: { [layer.id]: "b" } })[0]?.sortId).toBe(
      "b",
    );
    expect(states([SAMPLE_TILE_LAYER])[0]?.sortId).toBe("");
    expect(states([sortedBy()])[0]?.sortId).toBe("");
  });

  it("lists the features in the order of the chosen sort", () => {
    const layer = sortedBy({
      id: "n",
      label: "N",
      field: "n",
      direction: "asc",
    });
    const features = [item("two", { n: 2 }), item("one", { n: 1 })];
    const [shown] = states([layer], {
      enabled: [layer.id],
      results: {
        [layer.id]: {
          status: { kind: "ready", count: 2, updatedAt: NOW },
          features,
        },
      },
    });
    expect(ids(shown?.sorted ?? [])).toEqual(["one", "two"]);
    expect(ids(shown?.features ?? [])).toEqual(["two", "one"]);
  });

  describe("a tile layer that is on", () => {
    const on = (overrides: Partial<LayersViewState>) =>
      states([SAMPLE_TILE_LAYER], {
        enabled: [SAMPLE_TILE_LAYER.id],
        ...overrides,
      })[0]?.status.kind;
    const id = SAMPLE_TILE_LAYER.id;

    it("is on until something is reported", () => {
      expect(on({})).toBe("on");
    });

    it("is slow when its tiles were reported slow", () => {
      expect(on({ tilesSlow: { [id]: "t" } })).toBe("tiles-slow");
    });

    it("is unavailable when none loaded, which outranks slow", () => {
      expect(
        on({ tilesSlow: { [id]: "t" }, tilesUnavailable: { [id]: "t" } }),
      ).toBe("tiles-unavailable");
    });

    it("is in another format when so reported, which outranks both", () => {
      expect(
        on({
          tilesSlow: { [id]: "t" },
          tilesUnavailable: { [id]: "t" },
          tilesWrongFormat: { [id]: "t" },
        }),
      ).toBe("tiles-format");
    });
  });

  it("says which way to zoom for a layer outside its zoom window, ahead of anything it loaded", () => {
    const [limited] = states([SAMPLE_QUERY_LAYER], {
      enabled: [SAMPLE_QUERY_LAYER.id],
      view: { area: { west: 0, south: 0, east: 1, north: 1 }, zoom: 0 },
      results: {
        [SAMPLE_QUERY_LAYER.id]: {
          status: { kind: "ready", count: 1, updatedAt: NOW },
          features: [samplePoint("a")],
        },
      },
    });
    expect(limited?.status.kind).toBe("zoom-in");
    expect(limited?.features).toEqual([]);
  });

  it("does not limit a layer that is off, or a view inside the window", () => {
    const view = { area: { west: 0, south: 0, east: 1, north: 1 }, zoom: 0 };
    expect(states([SAMPLE_VECTOR_LAYER], { view })[0]?.status.kind).toBe("off");
    expect(
      states([SAMPLE_VECTOR_LAYER], {
        enabled: [SAMPLE_VECTOR_LAYER.id],
        view: { ...view, zoom: 10 },
      })[0]?.status.kind,
    ).toBe("on");
  });
});

describe("selectedOf and choicesOf", () => {
  const first = samplePoint("a");
  const second = samplePoint("b");
  const layer = (
    definition: LayerDefinition,
    overrides: Partial<DataLayerState> = {},
  ): DataLayerState => ({
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features: [first, second],
    sortId: "",
    sorted: [first, second],
    ...overrides,
  });
  const feed = layer(SAMPLE_FEED_LAYER);

  it("finds the open card's feature in its layer's features", () => {
    expect(
      selectedOf([feed], {}, { layerId: feed.definition.id, featureId: "b" }),
    ).toEqual({ layer: feed, feature: second });
  });

  it("is null with nothing open, for a layer that is gone and for a feature that is gone", () => {
    expect(selectedOf([feed], {}, null)).toBeNull();
    expect(
      selectedOf([feed], {}, { layerId: "gone", featureId: "a" }),
    ).toBeNull();
    expect(
      selectedOf([feed], {}, { layerId: feed.definition.id, featureId: "z" }),
    ).toBeNull();
  });

  it("keeps a query layer's card from its snapshot when a refresh no longer lists the feature", () => {
    const query = layer(SAMPLE_QUERY_LAYER, { features: [] });
    expect(
      selectedOf(
        [query],
        {},
        {
          layerId: query.definition.id,
          featureId: "a",
          snapshot: first,
        },
      ),
    ).toEqual({ layer: query, feature: first });
  });

  it("drops the snapshot of a query layer that is off, and of any other layer", () => {
    const off = layer(SAMPLE_QUERY_LAYER, { features: [], enabled: false });
    expect(
      selectedOf(
        [off],
        {},
        {
          layerId: off.definition.id,
          featureId: "a",
          snapshot: first,
        },
      ),
    ).toBeNull();
    const emptied = layer(SAMPLE_FEED_LAYER, { features: [] });
    expect(
      selectedOf(
        [emptied],
        {},
        {
          layerId: emptied.definition.id,
          featureId: "a",
          snapshot: first,
        },
      ),
    ).toBeNull();
  });

  it("prefers what a tap found over what the layer loaded", () => {
    const found = samplePoint("a", { title: "Found" });
    const identified = {
      [feed.definition.id]: { tiles: "t", features: [found] },
    };
    expect(
      selectedOf([feed], identified, {
        layerId: feed.definition.id,
        featureId: "a",
      })?.feature,
    ).toBe(found);
  });

  it("lists the choices that still have a feature, in order, and is null when none does", () => {
    expect(
      choicesOf([feed], {}, [
        { layerId: feed.definition.id, featureId: "b" },
        { layerId: "gone", featureId: "a" },
        { layerId: feed.definition.id, featureId: "a" },
      ]),
    ).toEqual([
      { layer: feed, feature: second },
      { layer: feed, feature: first },
    ]);
    expect(choicesOf([feed], {}, null)).toBeNull();
    expect(
      choicesOf([feed], {}, [{ layerId: feed.definition.id, featureId: "z" }]),
    ).toBeNull();
  });
});

describe("featuresFor", () => {
  it("gives what a tap found for the layer, else what the layer loaded", () => {
    const found = [samplePoint("t")];
    const loaded = [samplePoint("l")];
    const identified = { tapped: { tiles: "t", features: found } };
    expect(featuresFor(identified, "tapped", loaded)).toBe(found);
    expect(featuresFor(identified, "other", loaded)).toBe(loaded);
    expect(featuresFor(identified, "other", undefined)).toBeUndefined();
  });
});

describe("turnedOffOf and stillOff", () => {
  const known = new Map<string, LayerDefinition>([
    ["a", { ...SAMPLE_FEED_LAYER, id: "a" }],
    ["b", { ...SAMPLE_FEED_LAYER, id: "b" }],
  ]);

  it("keeps the ids of a batch that are still off and still listed", () => {
    expect(
      stillOff(
        { ids: ["a", "b", "gone"], before: [], group: null },
        ["b"],
        known,
      ),
    ).toEqual(["a"]);
  });

  it("describes the offer Undo would act on, with its group", () => {
    expect(
      turnedOffOf({ ids: ["a", "b"], before: [], group: "Samples" }, [], known),
    ).toEqual({
      count: 2,
      ids: ["a", "b"],
      group: "Samples",
    });
  });

  it("is null with no offer, and once every layer of it is on again or gone", () => {
    expect(turnedOffOf(null, [], known)).toBeNull();
    expect(
      turnedOffOf({ ids: ["a"], before: [], group: null }, ["a"], known),
    ).toBeNull();
    expect(
      turnedOffOf({ ids: ["gone"], before: [], group: null }, [], known),
    ).toBeNull();
  });
});

describe("urlValueOf", () => {
  it("lists the layers that are on with their controls, then the link's waiting ones", () => {
    expect(
      urlValueOf(
        ["a", "b"],
        { a: { window: "hour" } },
        { waiting: ["w", "x"], controls: { w: { window: "day" } } },
      ),
    ).toEqual({
      enabled: ["a", "b", "w", "x"],
      controls: { a: { window: "hour" }, b: {}, w: { window: "day" }, x: {} },
    });
  });

  it("is empty when nothing is on or waiting", () => {
    expect(urlValueOf([], {}, { waiting: [], controls: {} })).toEqual({
      enabled: [],
      controls: {},
    });
  });
});

describe("creditsOf", () => {
  const credit = (text: string) => ({
    ...SAMPLE_FEED_LAYER,
    attribution: [{ text }],
  });
  const byId = new Map<string, LayerDefinition>([
    ["a", { ...credit("Provider © {year}"), id: "a" }],
    ["b", { ...credit("Provider © {year}"), id: "b" }],
    ["c", { ...credit("Other"), id: "c" }],
  ]);

  it("lists a shared credit once, with the year written in, in the order the layers came on", () => {
    expect(creditsOf(["c", "a", "b"], byId, "2026").map((c) => c.text)).toEqual(
      ["Other", "Provider © 2026"],
    );
  });

  it("ignores an id the catalogue does not have, and lists none when nothing is on", () => {
    expect(creditsOf(["gone"], byId, "2026")).toEqual([]);
    expect(creditsOf([], byId, "2026")).toEqual([]);
  });
});
