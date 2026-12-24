// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LayerFeature,
  SAMPLE_ALERT_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createDataLayersHarness,
  type DataLayersHarness,
  settled,
} from "./dataLayersHarness";
import { createDetailRequest, type DetailRequest } from "./detailRequest";

const FEATURE = samplePoint("e1", {
  title: "Flood",
  area: "https://alerts.test/area?id=e1",
});
const OTHER = samplePoint("e2", {
  title: "Storm",
  area: "https://alerts.test/area?id=e2",
});
const SHAPE: LayerFeature = {
  id: "shape",
  geometry: {
    type: "LineString",
    coordinates: [
      [0, 0],
      [1, 1],
    ],
  },
  fields: {},
};

function setup(): {
  harness: DataLayersHarness;
  detail: DetailRequest;
  source: DataLayersHarness["services"]["fakes"]["layerSource"];
} {
  const harness = createDataLayersHarness([SAMPLE_ALERT_LAYER]);
  const source = harness.services.fakes.layerSource;
  source.setDetail(SAMPLE_ALERT_LAYER.id, [SHAPE]);
  const detail = createDetailRequest({
    layerSource: source,
    update: harness.update,
    announce: () => harness.announce,
  });
  return { harness, detail, source };
}

describe("createDetailRequest", () => {
  it("shows a source that throws as a failure", async () => {
    const { harness, detail, source } = setup();
    source.loadDetail = () => {
      throw new Error("no");
    };
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    await settled();
    expect(harness.getState().detail?.status).toBe("error");
  });

  it("shows the area as loading, then shown with its shapes, and says so politely", async () => {
    const { harness, detail } = setup();
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    expect(harness.getState().detail).toEqual({
      layerId: SAMPLE_ALERT_LAYER.id,
      featureId: "e1",
      status: "loading",
      shapes: [],
    });
    await settled();
    expect(harness.getState().detail).toMatchObject({
      status: "shown",
      shapes: [SHAPE],
    });
    expect(harness.said()).toEqual([
      {
        text: "Affected area of Flood shown on the map.",
        options: { priority: "polite" },
      },
    ]);
  });

  it("shows an error and says so assertively when the area cannot load", async () => {
    const { harness, detail, source } = setup();
    source.setDetail(SAMPLE_ALERT_LAYER.id, []);
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    await settled();
    expect(harness.getState().detail).toMatchObject({
      status: "error",
      shapes: [],
    });
    expect(harness.said()).toEqual([
      {
        text: "The affected area could not load. Try again.",
        options: { priority: "assertive" },
      },
    ]);
  });

  it("cancels the area being fetched and closes it on hide, and says nothing", async () => {
    const { harness, detail, source } = setup();
    const release = source.hold();
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    detail.hide();
    release();
    await settled();
    expect(harness.getState().detail).toBeNull();
    expect(source.detailRequests[0]?.signal?.aborted).toBe(true);
    expect(harness.said()).toEqual([]);
  });

  it("replaces the request in flight with the new one, so the old answer shows nothing", async () => {
    const { harness, detail, source } = setup();
    const release = source.hold();
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    detail.show(SAMPLE_ALERT_LAYER, OTHER);
    release();
    await settled();
    expect(
      source.detailRequests.map((request) => request.signal?.aborted),
    ).toEqual([true, false]);
    expect(harness.getState().detail).toMatchObject({
      featureId: "e2",
      status: "shown",
    });
  });

  it("aborts the request without touching the state on abort", async () => {
    const { harness, detail, source } = setup();
    const release = source.hold();
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    detail.abort();
    release();
    await settled();
    expect(source.detailRequests[0]?.signal?.aborted).toBe(true);
    expect(harness.getState().detail).toMatchObject({ status: "loading" });
    expect(harness.said()).toEqual([]);
  });

  it("says nothing for an area that arrives after its request was aborted, even from a source that ignores the signal", async () => {
    const { harness, source } = setup();
    let answer: (shapes: readonly LayerFeature[]) => void = () => {};
    const detail = createDetailRequest({
      layerSource: {
        load: (request) => source.load(request),
        identify: (request) => source.identify(request),
        loadDetail: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
      update: harness.update,
      announce: () => harness.announce,
    });
    detail.show(SAMPLE_ALERT_LAYER, FEATURE);
    detail.abort();
    answer([SHAPE]);
    await settled();
    expect(harness.getState().detail).toMatchObject({ status: "loading" });
    expect(harness.said()).toEqual([]);
  });

  it("does nothing on hide or abort when no request is in flight", () => {
    const { harness, detail } = setup();
    detail.abort();
    detail.hide();
    expect(harness.getState().detail).toBeNull();
  });
});
