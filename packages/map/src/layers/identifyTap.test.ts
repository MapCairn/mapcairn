// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type IdentifiableLayerDefinition,
  type IdentifyTarget,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  createDataLayersHarness,
  type DataLayersHarness,
  NOW,
  settled,
} from "./dataLayersHarness";
import { MAX_IDENTIFY_LAYERS } from "./identifyRun";
import { createIdentifyTap, type IdentifyTap } from "./identifyTap";

const TAP: IdentifyTarget = { latlng: { lat: -33.9, lng: 18.4 }, zoom: 10 };

/** An identifiable layer like the sample one, under another id and name. */
function identifiable(id: string, name: string): IdentifiableLayerDefinition {
  return { ...SAMPLE_IDENTIFY_LAYER, id, name };
}

const RAIN = identifiable("rain", "Rainfall");
const WIND = identifiable("wind", "Wind");

function setup(...layers: IdentifiableLayerDefinition[]): {
  harness: DataLayersHarness;
  tap: IdentifyTap;
  source: DataLayersHarness["services"]["fakes"]["layerSource"];
} {
  const harness = createDataLayersHarness(layers);
  const source = harness.services.fakes.layerSource;
  harness.enable(...layers.map(({ id }) => id));
  const tap = createIdentifyTap({
    layerSource: source,
    getState: harness.getState,
    update: harness.update,
    definitions: () => harness.definitions,
    now: () => NOW,
    announce: () => harness.announce,
  });
  return { harness, tap, source };
}

describe("createIdentifyTap", () => {
  it("opens the card of the one feature a layer finds, and says nothing", async () => {
    const { harness, tap, source } = setup(RAIN);
    source.setIdentified("rain", [samplePoint("a")]);
    const result = await tap.identifyAt(TAP);
    expect(result).toEqual({ asked: 1, found: 1 });
    expect(harness.getState().selection).toMatchObject({
      layerId: "rain",
      featureId: "a",
    });
    expect(harness.getState().identifying).toBe(false);
    expect(harness.said()).toEqual([]);
  });

  it("asks for focus only when told to", async () => {
    const { harness, tap, source } = setup(RAIN);
    source.setIdentified("rain", [samplePoint("a")]);
    await tap.identifyAt(TAP, { focus: true });
    expect(harness.getState().focusRequest).toBe(1);
    await tap.identifyAt(TAP);
    expect(harness.getState().focusRequest).toBe(1);
  });

  it("opens a list of the features found together, and says how many", async () => {
    const { harness, tap, source } = setup(RAIN, WIND);
    source.setIdentified("rain", [samplePoint("a")]);
    source.setIdentified("wind", [samplePoint("b")]);
    const result = await tap.identifyAt(TAP);
    expect(result).toEqual({ asked: 2, found: 2 });
    expect(harness.getState().selection).toBeNull();
    expect(harness.getState().choices).toEqual([
      { layerId: "rain", featureId: "a" },
      { layerId: "wind", featureId: "b" },
    ]);
    expect(harness.said()).toEqual([
      {
        text: "2 features here. Choose one from the list.",
        options: { priority: "polite", keep: true },
      },
    ]);
  });

  it("says which layer did not answer, and keeps what the others found", async () => {
    const { harness, tap, source } = setup(RAIN, WIND);
    source.setIdentified("rain", [samplePoint("a")]);
    source.failIdentify("wind", "network");
    const result = await tap.identifyAt(TAP);
    expect(result).toEqual({ asked: 2, found: 1 });
    expect(harness.getState().selection).toMatchObject({ featureId: "a" });
    expect(harness.said()).toHaveLength(1);
    expect(harness.said()[0]?.text).toContain("Wind");
    expect(harness.said()[0]?.options).toMatchObject({ keep: true });
  });

  it("takes a value a plain-JavaScript source returns without a promise as its answer, and clears the lookup", async () => {
    const { harness, tap, source } = setup(RAIN);
    vi.spyOn(source, "identify").mockReturnValue([
      samplePoint("a"),
    ] as unknown as ReturnType<typeof source.identify>);
    const result = await tap.identifyAt(TAP);
    expect(result).toEqual({ asked: 1, found: 1 });
    expect(harness.getState().selection).toMatchObject({ featureId: "a" });
    expect(harness.getState().identifying).toBe(false);
  });

  it("asks no more than the cap, in catalogue order, and says so", async () => {
    const layers = Array.from({ length: MAX_IDENTIFY_LAYERS + 1 }, (_, index) =>
      identifiable(`layer-${index}`, `Layer ${index}`),
    );
    const { tap, source } = setup(...layers);
    const result = await tap.identifyAt(TAP);
    expect(result?.asked).toBe(MAX_IDENTIFY_LAYERS);
    expect(
      source.identifyRequests.map(({ definition }) => definition.id),
    ).toEqual(layers.slice(0, MAX_IDENTIFY_LAYERS).map(({ id }) => id));
  });

  it("resolves at once with nothing asked when no layer holds the place, and changes nothing", async () => {
    const elsewhere: IdentifiableLayerDefinition = {
      ...RAIN,
      source: { ...RAIN.source, bounds: [0, 0, 1, 1] },
    };
    const { harness, tap, source } = setup(elsewhere);
    const before = harness.getState();
    expect(await tap.identifyAt(TAP)).toEqual({ asked: 0, found: 0 });
    expect(source.identifyRequests).toHaveLength(0);
    expect(harness.getState()).toBe(before);
    expect(tap.cancel()).toBe(false);
  });

  it("shows the tap as in flight until it settles", async () => {
    const { harness, tap, source } = setup(RAIN);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    expect(harness.getState().identifying).toBe(true);
    release();
    await pending;
    expect(harness.getState().identifying).toBe(false);
  });

  it("cancels the tap in flight, which then opens and says nothing", async () => {
    const { harness, tap, source } = setup(RAIN);
    source.setIdentified("rain", [samplePoint("a")]);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    expect(tap.cancel()).toBe(true);
    expect(harness.getState().identifying).toBe(false);
    release();
    expect(await pending).toBeNull();
    expect(harness.getState().selection).toBeNull();
    expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
    expect(tap.cancel()).toBe(false);
  });

  it("replaces the tap in flight when another starts", async () => {
    const { harness, tap, source } = setup(RAIN);
    source.setIdentified("rain", [samplePoint("a")]);
    const release = source.holdIdentify("rain");
    const first = tap.identifyAt(TAP);
    const second = tap.identifyAt(TAP);
    release();
    expect(await first).toBeNull();
    expect(await second).toEqual({ asked: 1, found: 1 });
    expect(harness.getState().selection).toMatchObject({ featureId: "a" });
  });

  it("aborts the request of a layer turned off while it was asked", async () => {
    const { harness, tap, source } = setup(RAIN, WIND);
    source.setIdentified("wind", [samplePoint("b")]);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    await settled();
    harness.update((state) => ({ ...state, enabled: ["wind"] }));
    tap.abortStale();
    release();
    expect(await pending).toEqual({ asked: 1, found: 1 });
    expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
    expect(harness.getState().selection).toMatchObject({ layerId: "wind" });
  });

  it("aborts the request of a layer whose tiles changed while it was asked", async () => {
    const { harness, tap, source } = setup(RAIN);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    await settled();
    harness.update((state) => ({
      ...state,
      controls: { ...state.controls, rain: { period: "100" } },
    }));
    tap.abortStale();
    release();
    expect(await pending).toBeNull();
    expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
  });

  it("leaves a request alone when what is shown has not changed", async () => {
    const { tap, source } = setup(RAIN);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    await settled();
    tap.abortStale();
    expect(source.identifyRequests[0]?.signal?.aborted).toBe(false);
    release();
    await pending;
  });

  it("drops an answer for a layer turned off before the others answered", async () => {
    const { harness, tap, source } = setup(RAIN, WIND);
    source.setIdentified("rain", [samplePoint("a")]);
    source.setIdentified("wind", [samplePoint("b")]);
    const release = source.holdIdentify("wind");
    const pending = tap.identifyAt(TAP);
    await settled();
    harness.update((state) => ({ ...state, enabled: ["wind"] }));
    release();
    expect(await pending).toEqual({ asked: 1, found: 1 });
    expect(harness.getState().selection).toMatchObject({ layerId: "wind" });
  });

  it("aborts the tap on dispose without changing the state", async () => {
    const { harness, tap, source } = setup(RAIN);
    const release = source.holdIdentify("rain");
    const pending = tap.identifyAt(TAP);
    tap.dispose();
    release();
    expect(await pending).toBeNull();
    expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
    expect(harness.getState().identifying).toBe(true);
    expect(tap.cancel()).toBe(false);
  });

  it("does nothing on abortStale or dispose when no tap is in flight", () => {
    const { tap } = setup(RAIN);
    tap.abortStale();
    tap.dispose();
    expect(tap.cancel()).toBe(false);
  });
});
