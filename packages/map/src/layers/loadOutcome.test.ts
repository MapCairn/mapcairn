// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  LayerError,
  type LayerSource,
  SAMPLE_FEED_LAYER,
  SAMPLE_QUERY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inEnglish } from "../ui/LiveRegion/englishAnnounce";
import {
  loadOutcome,
  outcomeOfFailure,
  outcomeOfFeatures,
} from "./loadOutcome";
import type { WantedLoad } from "./loadRequests";

const NOW = 1_000;
const points = (count: number) =>
  Array.from({ length: count }, (_, index) => samplePoint(`p${index}`));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("outcomeOfFeatures", () => {
  it("refuses a bare list from a source, which must resolve to { features }", () => {
    expect(() =>
      outcomeOfFeatures(SAMPLE_FEED_LAYER, points(2) as never, NOW),
    ).toThrow(LayerError);
  });

  it("shows every feature of a feed, stamped, and says how many", () => {
    expect(
      inEnglish(
        outcomeOfFeatures(SAMPLE_FEED_LAYER, { features: points(5) }, NOW),
      ),
    ).toEqual({
      result: {
        status: { kind: "ready", count: 5, updatedAt: NOW },
        features: points(5),
      },
      spoken: {
        state: "ready",
        message: "Sample points: 5 shown on the map.",
        priority: "polite",
      },
    });
  });

  it("shows a query layer's features in full up to its cap", () => {
    const { result, spoken } = outcomeOfFeatures(
      SAMPLE_QUERY_LAYER,
      { features: points(3) },
      NOW,
    );
    expect(result.status).toEqual({ kind: "ready", count: 3, updatedAt: NOW });
    expect(spoken.state).toBe("ready");
  });

  it("draws only the first features of a query layer over its cap, and says so", () => {
    const { result, spoken } = outcomeOfFeatures(
      SAMPLE_QUERY_LAYER,
      { features: points(4) },
      NOW,
    );
    expect(result.status).toEqual({
      kind: "ready",
      count: 3,
      updatedAt: NOW,
      capped: true,
    });
    expect(result.features).toEqual(points(3));
    expect(inEnglish(spoken)).toEqual({
      state: "capped",
      message: "Sample query: showing the first 3. Zoom in to see more.",
      priority: "polite",
    });
  });
});

describe("outcomeOfFeatures given a load result", () => {
  it("reads a result with no truncated flag as not capped", () => {
    const { result } = outcomeOfFeatures(
      SAMPLE_QUERY_LAYER,
      { features: points(2) },
      NOW,
    );
    expect(result.status).toEqual({ kind: "ready", count: 2, updatedAt: NOW });
  });

  it("says a query layer is capped when the source says more exist, with no extra feature", () => {
    const { result, spoken } = outcomeOfFeatures(
      SAMPLE_QUERY_LAYER,
      { features: points(3), truncated: true },
      NOW,
    );
    expect(result.status).toEqual({
      kind: "ready",
      count: 3,
      updatedAt: NOW,
      capped: true,
    });
    expect(result.features).toEqual(points(3));
    expect(spoken.state).toBe("capped");
  });

  it("ignores truncated for a layer that is not a query layer", () => {
    const { result } = outcomeOfFeatures(
      SAMPLE_FEED_LAYER,
      { features: points(2), truncated: true },
      NOW,
    );
    expect(result.status).toEqual({ kind: "ready", count: 2, updatedAt: NOW });
  });
});

describe("outcomeOfFailure", () => {
  it("is nothing for an aborted load", () => {
    expect(
      outcomeOfFailure(SAMPLE_FEED_LAYER, new LayerError("aborted"), NOW),
    ).toBeNull();
  });

  it("is an empty layer, in its own words, for an empty feed", () => {
    expect(
      inEnglish(
        outcomeOfFailure(SAMPLE_FEED_LAYER, new LayerError("empty"), NOW),
      ),
    ).toEqual({
      result: { status: { kind: "empty", updatedAt: NOW }, features: [] },
      spoken: {
        state: "empty",
        message: "Sample points: No sample points right now.",
        priority: "polite",
      },
    });
  });

  it("is an error, said assertively, for a failure", () => {
    expect(
      inEnglish(
        outcomeOfFailure(SAMPLE_FEED_LAYER, new LayerError("network"), NOW),
      ),
    ).toEqual({
      result: { status: { kind: "error", error: "network" }, features: [] },
      spoken: {
        state: "error",
        message: "Sample points could not load. Check your connection.",
        priority: "assertive",
      },
    });
  });

  it("says a network failure while the device is offline is because of that, politely", () => {
    expect(
      inEnglish(
        outcomeOfFailure(
          SAMPLE_FEED_LAYER,
          new LayerError("network"),
          NOW,
          true,
        ),
      ),
    ).toEqual({
      result: {
        status: { kind: "error", error: "network", offline: true },
        features: [],
      },
      spoken: {
        state: "error",
        message: "Sample points did not load: you are offline.",
        priority: "polite",
      },
    });
  });

  it("says a refused credential is that, assertively, even offline", () => {
    expect(
      inEnglish(
        outcomeOfFailure(
          SAMPLE_FEED_LAYER,
          new LayerError("unauthorized"),
          NOW,
          true,
        ),
      ),
    ).toEqual({
      result: {
        status: { kind: "error", error: "unauthorized" },
        features: [],
      },
      spoken: {
        state: "error",
        message: "Sample points could not load: access was refused.",
        priority: "assertive",
      },
    });
  });

  it("keeps the wording for a response that was wrong, even offline", () => {
    expect(
      outcomeOfFailure(SAMPLE_FEED_LAYER, new LayerError("invalid"), NOW, true)
        ?.result.status,
    ).toEqual({ kind: "error", error: "invalid" });
  });

  it("counts an error that is not a layer error as no answer", () => {
    expect(
      outcomeOfFailure(SAMPLE_FEED_LAYER, new TypeError("boom"), NOW)?.result
        .status,
    ).toEqual({ kind: "error", error: "network" });
  });
});

describe("loadOutcome", () => {
  const wanted: WantedLoad = {
    id: SAMPLE_FEED_LAYER.id,
    definition: SAMPLE_FEED_LAYER,
    key: "key",
    controls: { window: "day" },
    refreshes: 0,
  };

  it("asks the source for the layer, its controls and the clock, and shows what comes back", async () => {
    const { fakes } = createFakeServices();
    fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, points(2));
    const signal = new AbortController().signal;
    const outcome = await loadOutcome(
      fakes.layerSource,
      wanted,
      () => NOW,
      signal,
    );
    expect(outcome?.result.status).toEqual({
      kind: "ready",
      count: 2,
      updatedAt: NOW,
    });
    expect(fakes.layerSource.requests[0]).toMatchObject({
      definition: SAMPLE_FEED_LAYER,
      controls: { window: "day" },
      now: NOW,
      signal,
    });
    expect("area" in (fakes.layerSource.requests[0] ?? {})).toBe(false);
  });

  it("asks for fresh data only when the load says so", async () => {
    const { fakes } = createFakeServices();
    fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, points(1));
    const signal = new AbortController().signal;
    await loadOutcome(fakes.layerSource, wanted, () => NOW, signal);
    await loadOutcome(
      fakes.layerSource,
      { ...wanted, fresh: true },
      () => NOW,
      signal,
    );
    expect("fresh" in (fakes.layerSource.requests[0] ?? {})).toBe(false);
    expect(fakes.layerSource.requests[1]?.fresh).toBe(true);
  });

  it("passes on the window of a query layer", async () => {
    const { fakes } = createFakeServices();
    fakes.layerSource.setFeatures(SAMPLE_QUERY_LAYER.id, points(1));
    const area = { west: 1, south: 2, east: 3, north: 4 };
    await loadOutcome(
      fakes.layerSource,
      { ...wanted, definition: SAMPLE_QUERY_LAYER, area },
      () => NOW,
      new AbortController().signal,
    );
    expect(fakes.layerSource.requests[0]?.area).toEqual(area);
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("no");
      },
    ],
    ["resolves to a bare list", async () => points(1)],
  ])("describes a source that %s as a failure", async (_, load) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const outcome = await loadOutcome(
      { load } as unknown as LayerSource,
      wanted,
      () => NOW,
      new AbortController().signal,
    );
    expect(outcome?.result.status.kind).toBe("error");
  });

  it("tells a developer whose source resolves to a list what is wrong", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await loadOutcome(
      { load: async () => points(1) } as unknown as LayerSource,
      wanted,
      () => NOW,
      new AbortController().signal,
    );
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining("must resolve to { features, truncated? }"),
    );
  });

  it("describes a failure, and says nothing for a load whose signal was aborted", async () => {
    const { fakes } = createFakeServices();
    fakes.layerSource.fail(SAMPLE_FEED_LAYER.id, "network");
    const failed = await loadOutcome(
      fakes.layerSource,
      wanted,
      () => NOW,
      new AbortController().signal,
    );
    expect(failed?.result.status).toEqual({ kind: "error", error: "network" });

    const offline = await loadOutcome(
      fakes.layerSource,
      wanted,
      () => NOW,
      new AbortController().signal,
      () => true,
    );
    expect(offline?.result.status).toEqual({
      kind: "error",
      error: "network",
      offline: true,
    });

    const controller = new AbortController();
    const hold = fakes.layerSource.hold();
    const aborted = loadOutcome(
      fakes.layerSource,
      wanted,
      () => NOW,
      controller.signal,
    );
    controller.abort();
    hold();
    expect(await aborted).toBeNull();
  });
});

describe("loadOutcome messages are keys and parameters", () => {
  it("names the layer and the count for the catalog to word", () => {
    expect(
      outcomeOfFeatures(SAMPLE_FEED_LAYER, { features: points(5) }, NOW).spoken,
    ).toEqual({
      state: "ready",
      message: {
        key: "announce.layerLoaded",
        params: { name: "Sample points", count: 5 },
      },
      priority: "polite",
    });
    expect(
      outcomeOfFailure(SAMPLE_FEED_LAYER, new LayerError("network"), NOW)
        ?.spoken.message,
    ).toEqual({
      key: "announce.layerLoadFailed",
      params: { name: "Sample points" },
    });
  });
});
