// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  CONTRACT_IDENTIFY_LAYER,
  CONTRACT_LAYER,
  CONTRACT_OTHER_IDENTIFY_LAYER,
  runLayerSourceContract,
} from "../contracts/layerSource.contract";
import { identifyUrl } from "../layers/identify";
import type { IdentifyTarget } from "../ports/layers";
import { FakeLayerSource } from "./FakeLayerSource";
import {
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_QUERY_LAYER,
  samplePoint,
} from "./layerFixtures";

const IDENTIFY_LAYERS = [
  CONTRACT_IDENTIFY_LAYER,
  CONTRACT_OTHER_IDENTIFY_LAYER,
];

runLayerSourceContract("FakeLayerSource", () => {
  const source = new FakeLayerSource();
  return {
    source,
    controls: {
      respondWith: (points) => {
        source.setFeatures(
          CONTRACT_LAYER.id,
          points.map((point) =>
            samplePoint(point.id, { title: point.title }, [
              point.lng,
              point.lat,
            ]),
          ),
        );
      },
      respondWithDetailLine: (from, to) => {
        source.setDetail(CONTRACT_LAYER.id, [
          {
            id: "line",
            geometry: { type: "LineString", coordinates: [from, to] },
            fields: {},
          },
        ]);
      },
      respondWithOversizeAnswer: (kind) => {
        source.setOversizeAnswer(CONTRACT_LAYER.id, kind);
      },
      failWith: (kind) => {
        source.fail(CONTRACT_LAYER.id, kind);
      },
      hold: () => source.hold(),
      respondToIdentifyWith: (points) => {
        for (const { id } of IDENTIFY_LAYERS) {
          source.setIdentified(
            id,
            points.map((point) =>
              samplePoint(point.id, { title: point.title }, [
                point.lng,
                point.lat,
              ]),
            ),
          );
        }
      },
      failIdentifyWith: (kind) => {
        for (const { id } of IDENTIFY_LAYERS) {
          source.failIdentify(id, kind);
        }
      },
      holdIdentify: () => source.holdIdentify(CONTRACT_IDENTIFY_LAYER.id),
    },
  };
});

describe("FakeLayerSource", () => {
  const now = Date.UTC(2026, 10, 9);

  it("records each request with the URL it stands for", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_FEED_LAYER.id, [samplePoint("a")]);
    await source.load({
      definition: SAMPLE_FEED_LAYER,
      controls: { window: "hour", small: "false" },
      now,
    });
    expect(source.requests.map((request) => request.url)).toEqual([
      "https://sample.test/feed/all_hour.json",
    ]);
  });

  it("records a request for each side of the antimeridian", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_QUERY_LAYER.id, [samplePoint("a")]);
    await source.load({
      definition: SAMPLE_QUERY_LAYER,
      controls: {},
      now,
      area: { west: 177, south: -19, east: 183, north: -15 },
    });
    expect(source.requests.map((request) => request.url)).toEqual([
      "https://query.test/items?bbox=177,-19,180,-15&limit=4",
      "https://query.test/items?bbox=-180,-19,-177,-15&limit=4",
    ]);
  });

  it("returns nothing for a layer it was not told about, as an empty error", async () => {
    await expect(
      new FakeLayerSource().load({
        definition: SAMPLE_FEED_LAYER,
        controls: {},
        now,
      }),
    ).rejects.toMatchObject({ kind: "empty" });
  });

  it("can succeed again after a failure", async () => {
    const source = new FakeLayerSource();
    source.fail(SAMPLE_FEED_LAYER.id, "network");
    source.setFeatures(SAMPLE_FEED_LAYER.id, [samplePoint("a")]);
    await expect(
      source.load({ definition: SAMPLE_FEED_LAYER, controls: {}, now }),
    ).resolves.toHaveProperty("features.length", 1);
  });

  it("refuses an oversize detail as invalid while the features still load", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_ALERT_LAYER.id, [samplePoint("a")]);
    source.setDetail(SAMPLE_ALERT_LAYER.id, [samplePoint("shape")]);
    source.setOversizeAnswer(SAMPLE_ALERT_LAYER.id, "detail");
    await expect(
      source.load({ definition: SAMPLE_ALERT_LAYER, controls: {}, now }),
    ).resolves.toHaveProperty("features.length", 1);
    await expect(
      source.loadDetail({
        definition: SAMPLE_ALERT_LAYER,
        feature: samplePoint("a", { area: "https://alerts.test/g" }),
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
  });

  it("refuses an oversize feed as invalid while its detail still loads", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_ALERT_LAYER.id, [samplePoint("a")]);
    source.setDetail(SAMPLE_ALERT_LAYER.id, [samplePoint("shape")]);
    source.setOversizeAnswer(SAMPLE_ALERT_LAYER.id, "feed");
    await expect(
      source.load({ definition: SAMPLE_ALERT_LAYER, controls: {}, now }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      source.loadDetail({
        definition: SAMPLE_ALERT_LAYER,
        feature: samplePoint("a", { area: "https://alerts.test/g" }),
      }),
    ).resolves.toHaveLength(1);
  });

  it("records detail requests and rejects an empty detail", async () => {
    const source = new FakeLayerSource();
    const feature = samplePoint("a", { area: "https://alerts.test/g" });
    await expect(
      source.loadDetail({ definition: SAMPLE_ALERT_LAYER, feature }),
    ).rejects.toMatchObject({ kind: "empty" });
    expect(source.detailRequests.map((request) => request.url)).toEqual([
      "https://alerts.test/g",
    ]);
  });

  it("rejects a detail request aborted before it starts", async () => {
    const source = new FakeLayerSource();
    await expect(
      source.loadDetail({
        definition: SAMPLE_ALERT_LAYER,
        feature: samplePoint("a", { area: "https://alerts.test/g" }),
        signal: AbortSignal.abort(),
      }),
    ).rejects.toMatchObject({ kind: "aborted" });
  });

  describe("identify", () => {
    const at: IdentifyTarget = {
      position: { lat: -33.9249, lng: 18.4241 },
      zoom: 10,
    };
    const ask = (source: FakeLayerSource) =>
      source.identify({
        definition: SAMPLE_IDENTIFY_LAYER,
        controls: { period: "100" },
        now,
        at,
      });

    it("records each request with the URL a real source would fetch", async () => {
      const source = new FakeLayerSource();
      await ask(source);
      expect(source.identifyRequests.map((request) => request.url)).toEqual([
        identifyUrl(SAMPLE_IDENTIFY_LAYER, { period: "100" }, now, at),
      ]);
    });

    it("finds nothing for a layer it was not told about, without an error", async () => {
      await expect(ask(new FakeLayerSource())).resolves.toEqual([]);
    });

    it("answers with the last features set for the layer, and can succeed after a failure", async () => {
      const source = new FakeLayerSource();
      source.failIdentify(SAMPLE_IDENTIFY_LAYER.id, "invalid");
      source.setIdentified(SAMPLE_IDENTIFY_LAYER.id, [samplePoint("a")]);
      source.setIdentified(SAMPLE_IDENTIFY_LAYER.id, [
        samplePoint("b"),
        samplePoint("c"),
      ]);
      const features = await ask(source);
      expect(features.map((feature) => feature.id)).toEqual(["b", "c"]);
    });

    it("does not let hold() or a feed's outcome affect identify", async () => {
      const source = new FakeLayerSource();
      source.fail(SAMPLE_IDENTIFY_LAYER.id, "network");
      source.hold();
      await expect(ask(source)).resolves.toEqual([]);
    });

    it("does not let a held identify hold a load", async () => {
      const source = new FakeLayerSource();
      source.holdIdentify(SAMPLE_FEED_LAYER.id);
      source.setFeatures(SAMPLE_FEED_LAYER.id, [samplePoint("a")]);
      await expect(
        source.load({ definition: SAMPLE_FEED_LAYER, controls: {}, now }),
      ).resolves.toHaveProperty("features.length", 1);
    });

    it("refuses, as a real source does, a tap it cannot build a URL for or a URL that is not https, and records neither", async () => {
      const source = new FakeLayerSource();
      await expect(
        source.identify({
          definition: SAMPLE_IDENTIFY_LAYER,
          controls: {},
          now,
          at: { ...at, zoom: Number.NaN },
        }),
      ).rejects.toMatchObject({ kind: "invalid" });
      await expect(
        source.identify({
          definition: {
            ...SAMPLE_IDENTIFY_LAYER,
            identify: {
              ...SAMPLE_IDENTIFY_LAYER.identify,
              url: "http://api.test/identify?bbox={bbox}",
            },
          },
          controls: { period: "100" },
          now,
          at,
        }),
      ).rejects.toMatchObject({ kind: "invalid" });
      expect(source.identifyRequests).toEqual([]);
    });

    it("lets a release end only its own hold, not a later one on the same layer", async () => {
      const source = new FakeLayerSource();
      source.setIdentified(SAMPLE_IDENTIFY_LAYER.id, [samplePoint("a")]);
      const first = source.holdIdentify(SAMPLE_IDENTIFY_LAYER.id);
      const second = source.holdIdentify(SAMPLE_IDENTIFY_LAYER.id);
      first();
      let settled = false;
      const asking = ask(source).then(() => {
        settled = true;
      });
      await Promise.resolve();
      await Promise.resolve();
      expect(settled).toBe(false);
      second();
      await asking;
      expect(settled).toBe(true);
    });

    it("stops holding once released, so a later identify answers at once", async () => {
      const source = new FakeLayerSource();
      source.setIdentified(SAMPLE_IDENTIFY_LAYER.id, [samplePoint("a")]);
      const release = source.holdIdentify(SAMPLE_IDENTIFY_LAYER.id);
      release();
      await expect(ask(source)).resolves.toHaveLength(1);
    });
  });
});
