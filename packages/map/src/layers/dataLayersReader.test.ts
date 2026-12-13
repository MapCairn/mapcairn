// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createDataLayersHarness, NOW, settled } from "./dataLayersHarness";
import { createDataLayersReader } from "./dataLayersReader";
import { createDataLayersSession } from "./dataLayersSession";

function setup() {
  const harness = createDataLayersHarness();
  const { services } = harness;
  const session = createDataLayersSession({
    catalogue: services.layers,
    layerSource: services.fakes.layerSource,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  return { session, reader: createDataLayersReader(session) };
}

describe("createDataLayersReader", () => {
  it("gives the same object while nothing it is made from has changed", () => {
    const { session, reader } = setup();
    session.connect();

    const first = reader.read("en-GB");

    expect(reader.read("en-GB")).toBe(first);
  });

  it("gives a new view when the session's state changes, and keeps the parts that did not move", async () => {
    const { session, reader } = setup();
    session.connect();
    await settled();
    const before = reader.read("en-GB");

    session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    const after = reader.read("en-GB");

    expect(after).not.toBe(before);
    expect(after.urlValue).not.toBe(before.urlValue);
    expect(after.catalogue).toBe(before.catalogue);
    expect(
      after.layers.find(
        ({ definition }) => definition.id === SAMPLE_TILE_LAYER.id,
      ),
    ).toMatchObject({ enabled: true });
  });

  it("reads the layers that are on as the order on the map, top first, and keeps the list while it does not change", async () => {
    const { session, reader } = setup();
    session.connect();
    await settled();
    session.setEnabled(SAMPLE_TILE_LAYER.id, true);
    session.setEnabled(SAMPLE_FEED_LAYER.id, true);
    const ids = (view: ReturnType<typeof reader.read>) =>
      view.order.map(({ definition }) => definition.id);

    const first = reader.read("en-GB");
    expect(ids(first)).toEqual([SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id]);
    expect(first.urlValue.enabled).toEqual([
      SAMPLE_TILE_LAYER.id,
      SAMPLE_FEED_LAYER.id,
    ]);

    session.setControl(SAMPLE_TILE_LAYER.id, "date", "2026-11-08");
    expect(reader.read("en-GB").order).not.toBe(first.order);

    session.moveLayer(SAMPLE_FEED_LAYER.id, "down");
    const moved = reader.read("en-GB");
    expect(ids(moved)).toEqual([SAMPLE_TILE_LAYER.id, SAMPLE_FEED_LAYER.id]);
    expect(moved.urlValue.enabled).toEqual([
      SAMPLE_FEED_LAYER.id,
      SAMPLE_TILE_LAYER.id,
    ]);
  });

  it("gives a new view for another language, with the same actions", () => {
    const { session, reader } = setup();
    session.connect();
    const english = reader.read("en-GB");

    const afrikaans = reader.read("af");

    expect(afrikaans).not.toBe(english);
    expect(afrikaans.setEnabled).toBe(english.setEnabled);
    expect(reader.read("af")).toBe(afrikaans);
  });

  it("hands on every action of the session as its own, not a copy", () => {
    const { session, reader } = setup();
    const read = reader.read("en-GB");

    const shared = Object.entries(read).filter(
      ([name, value]) =>
        typeof value === "function" &&
        name !== "now" &&
        name in session &&
        typeof session[name as keyof typeof session] === "function",
    );

    expect(shared.map(([name]) => name)).toEqual(
      expect.arrayContaining([
        "setEnabled",
        "turnOff",
        "undoTurnOff",
        "moveLayer",
        "select",
        "choose",
        "consumeFocus",
      ]),
    );
    for (const [name, action] of shared) {
      expect(action, name).toBe(session[name as keyof typeof session]);
    }
  });

  it("reads the focus request as pending only while it is ahead of what was acted on", () => {
    const { session, reader } = setup();
    session.connect();
    const before = reader.read("en-GB");
    expect(before.focusRequest).toBe(0);
    expect(before.focusPending).toBe(false);

    session.select(SAMPLE_TILE_LAYER.id, "missing", { focus: true });
    const requested = reader.read("en-GB");
    expect(requested.focusRequest).toBe(1);
    expect(requested.focusPending).toBe(true);

    requested.consumeFocus();
    const handled = reader.read("en-GB");
    expect(handled.focusRequest).toBe(1);
    expect(handled.focusPending).toBe(false);
  });

  it("never connects the session", () => {
    const { session, reader } = setup();
    const connect = vi.spyOn(session, "connect");

    reader.read("en-GB");

    expect(connect).not.toHaveBeenCalled();
  });
});
