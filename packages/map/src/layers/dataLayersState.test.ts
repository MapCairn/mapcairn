// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type CatalogueState,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  applyCatalogue,
  initialState,
  reportedTilesFor,
  type SessionState,
  tilesOf,
  withControl,
  withEnabled,
  withIdentified,
  withLayersOff,
  withLoading,
  withOpened,
  withUndone,
} from "./dataLayersState";
import type { WantedLoad } from "./loadRequests";

const NOW = Date.UTC(2026, 10, 9, 12);
const LAYERS: readonly LayerDefinition[] = [
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
];
const FEED = SAMPLE_FEED_LAYER.id;
const TILES = SAMPLE_TILE_LAYER.id;
const READY = { kind: "ready", count: 1, updatedAt: NOW } as const;
const BY_ID = new Map(LAYERS.map((layer) => [layer.id, layer]));

function ready(layers: readonly LayerDefinition[]): CatalogueState {
  return { status: "ready", layers, skipped: [], refresh: "idle" };
}

function wanted(definition: WantedLoad["definition"]): WantedLoad {
  return {
    id: definition.id,
    definition,
    key: "k",
    controls: {},
    refreshes: 0,
  };
}

function started(): SessionState {
  return initialState(undefined, ready(LAYERS), false, NOW);
}

/** The state with both layers on, a result and a found feature for the feed, and a card open on it. */
function withFeedOpen(state: SessionState): SessionState {
  const feature = samplePoint("one");
  return {
    ...state,
    enabled: [FEED, TILES],
    results: { [FEED]: { status: READY, features: [feature] } },
    selection: { layerId: FEED, featureId: "one" },
    choices: [{ layerId: FEED, featureId: "one" }],
    detail: { layerId: FEED, featureId: "one", status: "shown", shapes: [] },
    tilesSlow: { [TILES]: "https://tiles.test/slow" },
  };
}

describe("withEnabled", () => {
  it("turns a layer on without touching the others", () => {
    const next = withEnabled(
      { ...started(), enabled: [TILES] },
      SAMPLE_FEED_LAYER,
      true,
      BY_ID,
    );
    expect(next.enabled).toEqual([TILES, FEED]);
  });

  it("puts a layer at the top of its kind, below the kinds above it", () => {
    const next = withEnabled(
      { ...started(), enabled: [FEED] },
      SAMPLE_TILE_LAYER,
      true,
      BY_ID,
    );
    expect(next.enabled).toEqual([TILES, FEED]);
  });

  it("leaves a stack a link wrote out of order as it is", () => {
    const next = withEnabled(
      { ...started(), enabled: [FEED, TILES] },
      SAMPLE_QUERY_LAYER,
      true,
      new Map([...BY_ID, [SAMPLE_QUERY_LAYER.id, SAMPLE_QUERY_LAYER]]),
    );
    expect(next.enabled).toEqual([FEED, TILES, SAMPLE_QUERY_LAYER.id]);
  });

  it("lets go of the Undo offer, as a switch by hand is the next action", () => {
    const off = withLayersOff(started(), new Set([FEED]), null);
    expect(withEnabled(off, SAMPLE_FEED_LAYER, true, BY_ID).undo).toBeNull();
  });

  it("turns it off and clears its result, open card, choices and affected area", () => {
    const next = withEnabled(
      withFeedOpen(started()),
      SAMPLE_FEED_LAYER,
      false,
      BY_ID,
    );
    expect(next.enabled).toEqual([TILES]);
    expect(next.results[FEED]).toBeUndefined();
    expect(next.selection).toBeNull();
    expect(next.choices).toBeNull();
    expect(next.detail).toBeNull();
    expect(next.tilesSlow[TILES]).toBe("https://tiles.test/slow");
  });

  it("clears the tile reports of the layer it turns on", () => {
    const next = withEnabled(
      withFeedOpen(started()),
      SAMPLE_TILE_LAYER,
      false,
      BY_ID,
    );
    expect(next.tilesSlow).toEqual({});
    expect(next.selection).toEqual({ layerId: FEED, featureId: "one" });
  });
});

describe("withLayersOff", () => {
  it("turns the batch off and offers it back, with the group it came from", () => {
    const next = withLayersOff(
      withFeedOpen(started()),
      new Set([FEED, TILES]),
      "Imagery",
    );
    expect(next.enabled).toEqual([]);
    expect(next.undo).toEqual({
      ids: [FEED, TILES],
      before: [FEED, TILES],
      group: "Imagery",
    });
    expect(next.results).toEqual({});
    expect(next.selection).toBeNull();
  });

  it("keeps the layers it was not asked to turn off", () => {
    const next = withLayersOff(withFeedOpen(started()), new Set([TILES]), null);
    expect(next.enabled).toEqual([FEED]);
    expect(next.undo).toEqual({
      ids: [TILES],
      before: [FEED, TILES],
      group: null,
    });
    expect(next.results[FEED]?.features).toHaveLength(1);
  });
});

describe("withUndone", () => {
  const NONE = { ids: [], before: [], group: null };

  it("turns the offered layers back on, in the places they had, and lets the offer go", () => {
    const off = withLayersOff(withFeedOpen(started()), new Set([FEED]), null);
    const next = withUndone(off, off.undo ?? NONE, BY_ID);
    expect(next.enabled).toEqual([FEED, TILES]);
    expect(next.undo).toBeNull();
  });

  it("restores a stack that a link wrote out of band order", () => {
    const stacked = { ...started(), enabled: [FEED, TILES] };
    const off = withLayersOff(stacked, new Set([FEED, TILES]), null);
    expect(withUndone(off, off.undo ?? NONE, BY_ID).enabled).toEqual([
      FEED,
      TILES,
    ]);
  });

  it("puts a layer that came since above the restored ones", () => {
    const off = withLayersOff(withFeedOpen(started()), new Set([FEED]), null);
    const since = { ...off, enabled: [TILES, SAMPLE_QUERY_LAYER.id] };
    const next = withUndone(since, off.undo ?? NONE, BY_ID);
    expect(next.enabled).toEqual([FEED, TILES, SAMPLE_QUERY_LAYER.id]);
  });

  it("adds nothing twice when asked again before a render", () => {
    const off = withLayersOff(withFeedOpen(started()), new Set([FEED]), null);
    const offer = off.undo ?? NONE;
    const once = withUndone(off, offer, BY_ID);
    expect(withUndone(once, offer, BY_ID).enabled).toEqual([FEED, TILES]);
  });

  it("leaves out a layer the catalogue no longer has", () => {
    const next = withUndone(
      started(),
      { ids: [FEED, "gone"], before: [FEED, "gone"], group: null },
      BY_ID,
    );
    expect(next.enabled).toEqual([FEED]);
  });
});

describe("withControl", () => {
  it("resolves the value against the definition, so an invalid one becomes the default", () => {
    const next = withControl(started(), SAMPLE_TILE_LAYER, "opacity", "7", NOW);
    expect(next.controls[TILES]?.opacity).toBe("0.8");
    const valid = withControl(
      started(),
      SAMPLE_TILE_LAYER,
      "opacity",
      "0.5",
      NOW,
    );
    expect(valid.controls[TILES]?.opacity).toBe("0.5");
  });

  it("forgets a report about tiles the layer no longer asks for", () => {
    const state = withFeedOpen(started());
    const next = withControl(
      state,
      SAMPLE_TILE_LAYER,
      "date",
      "2024-03-01",
      NOW,
    );
    expect(next.tilesSlow).toEqual({});
  });

  it("keeps a report when the tiles are the same ones", () => {
    const state = started();
    const tiles = tilesOf(SAMPLE_TILE_LAYER, state.controls[TILES] ?? {}, NOW);
    expect(tiles).toContain("https://tiles.test/");
    const next = withControl(
      { ...state, tilesSlow: { [TILES]: tiles ?? "" } },
      SAMPLE_TILE_LAYER,
      "opacity",
      "0.5",
      NOW,
    );
    expect(next.tilesSlow).toEqual({ [TILES]: tiles ?? "" });
  });
});

describe("withControl and what a tap found", () => {
  it("drops what a tap found for tiles the layer no longer shows, and its open card", () => {
    const state: SessionState = {
      ...started(),
      identified: {
        [TILES]: { tiles: "https://tiles.test/old", features: [] },
      },
      selection: { layerId: TILES, featureId: "x" },
    };
    const next = withControl(
      state,
      SAMPLE_TILE_LAYER,
      "date",
      "2024-03-01",
      NOW,
    );
    expect(next.identified[TILES]).toBeUndefined();
    expect(next.selection).toBeNull();
  });

  it("keeps what a tap found for the same tiles", () => {
    const state = started();
    const tiles =
      tilesOf(SAMPLE_TILE_LAYER, state.controls[TILES] ?? {}, NOW) ?? "";
    const found = {
      ...state,
      identified: { [TILES]: { tiles, features: [] } },
    };
    const next = withControl(found, SAMPLE_TILE_LAYER, "opacity", "0.5", NOW);
    expect(next.identified[TILES]).toEqual({ tiles, features: [] });
  });
});

describe("withOpened", () => {
  const one = { layerId: FEED, featureId: "one" };
  const two = { layerId: FEED, featureId: "two" };

  it("opens the card for one feature and asks for focus", () => {
    const next = withOpened(started(), [one], true);
    expect(next.selection).toEqual(one);
    expect(next.choices).toBeNull();
    expect(next.focusRequest).toBe(1);
  });

  it("opens the list for several, and asks for no focus when told not to", () => {
    const next = withOpened(started(), [one, two], false);
    expect(next.selection).toBeNull();
    expect(next.choices).toEqual([one, two]);
    expect(next.focusRequest).toBe(0);
  });
});

describe("withIdentified", () => {
  const entry = { tiles: "https://tiles.test/now", features: [] };

  it("keeps what each answering layer found, settles the tap and opens what was found", () => {
    const hit = { layerId: TILES, featureId: "f" };
    const next = withIdentified(
      { ...started(), identifying: true },
      { [TILES]: entry },
      [hit],
      true,
    );
    expect(next.identified[TILES]).toBe(entry);
    expect(next.identifying).toBe(false);
    expect(next.selection).toEqual(hit);
  });

  it("closes the card of a layer that answered with nothing, and keeps another's", () => {
    const state = withFeedOpen(started());
    const nothing = withIdentified(state, { [FEED]: entry }, [], false);
    expect(nothing.selection).toBeNull();
    expect(nothing.detail).toBeNull();
    const other = withIdentified(state, { [TILES]: entry }, [], false);
    expect(other.selection).toEqual(state.selection);
  });
});

describe("withLoading", () => {
  it("clears a feed's features while it loads", () => {
    const state = withFeedOpen(started());
    const next = withLoading(state, wanted(SAMPLE_FEED_LAYER), false);
    expect(next.results[FEED]).toEqual({
      status: { kind: "loading" },
      features: [],
    });
  });

  it("keeps a feed's features while a refresh of it loads", () => {
    const feature = samplePoint("one");
    const state: SessionState = {
      ...started(),
      results: { [FEED]: { status: READY, features: [feature] } },
    };
    const next = withLoading(state, wanted(SAMPLE_FEED_LAYER), true);
    expect(next.results[FEED]).toEqual({
      status: { kind: "loading" },
      features: [feature],
    });
  });

  it("keeps what a query layer draws while the next window loads", () => {
    const feature = samplePoint("one");
    const state: SessionState = {
      ...started(),
      results: {
        [SAMPLE_QUERY_LAYER.id]: {
          status: READY,
          features: [feature],
        },
      },
    };
    const next = withLoading(state, wanted(SAMPLE_QUERY_LAYER), false);
    expect(next.results[SAMPLE_QUERY_LAYER.id]).toEqual({
      status: { kind: "loading" },
      features: [feature],
    });
  });
});

describe("reportedTilesFor", () => {
  it("keeps a report about the tiles still asked for, and forgets another", () => {
    const reported = { [TILES]: "https://tiles.test/a" };
    expect(reportedTilesFor(reported, TILES, "https://tiles.test/a")).toBe(
      reported,
    );
    expect(reportedTilesFor(reported, TILES, "https://tiles.test/b")).toEqual(
      {},
    );
  });
});

describe("applyCatalogue", () => {
  it("starts with the layers the catalogue has, off, with their defaults", () => {
    const state = started();
    expect(state.enabled).toEqual([]);
    expect(state.known).toBe(LAYERS);
    expect(Object.keys(state.controls)).toContain(TILES);
  });

  it("drops an enabled layer the next list lacks and keeps the notice for it", () => {
    const next = applyCatalogue(
      { ...started(), enabled: [FEED, TILES] },
      ready([SAMPLE_TILE_LAYER]),
      true,
      NOW,
    );
    expect(next.enabled).toEqual([TILES]);
    expect(next.notice?.gone).toEqual([FEED]);
  });

  it("trims an Undo offer to the layers a refresh keeps, so a removed one is not turned on", () => {
    const offer = {
      ids: [FEED, TILES],
      before: [FEED, TILES],
      group: "Imagery",
    };
    const next = applyCatalogue(
      { ...started(), undo: offer },
      ready([SAMPLE_TILE_LAYER]),
      true,
      NOW,
    );
    expect(next.undo).toEqual({
      ids: [TILES],
      before: [FEED, TILES],
      group: "Imagery",
    });
  });

  it("lets an Undo offer go when a refresh removes every layer in it", () => {
    const next = applyCatalogue(
      { ...started(), undo: { ids: [FEED], before: [FEED], group: null } },
      ready([SAMPLE_TILE_LAYER]),
      true,
      NOW,
    );
    expect(next.undo).toBeNull();
  });

  it("keeps an Undo offer when a refresh removes none of its layers", () => {
    const offer = { ids: [TILES], before: [TILES], group: null };
    const next = applyCatalogue(
      { ...started(), undo: offer },
      ready([SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER]),
      true,
      NOW,
    );
    expect(next.undo).toBe(offer);
  });

  it("takes a list in once: the same state again changes no choice", () => {
    const state = started();
    const again = applyCatalogue(state, ready(LAYERS), false, NOW);
    expect(again.enabled).toBe(state.enabled);
    expect(again.known).toBe(state.known);
  });
});
