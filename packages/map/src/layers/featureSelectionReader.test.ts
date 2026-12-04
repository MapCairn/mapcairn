// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, MemoryFeatureSelection } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createDataLayersHarness, NOW, settled } from "./dataLayersHarness";
import { createDataLayersReader } from "./dataLayersReader";
import { createDataLayersSession } from "./dataLayersSession";
import { createFeatureSelectionReader } from "./featureSelectionReader";
import {
  createSelectionSession,
  DEFAULT_FORMATTERS,
  NO_SELECTION_STORE,
} from "./selectionSession";

async function setup(withStore = true) {
  const harness = createDataLayersHarness();
  const { services } = harness;
  const layersSession = createDataLayersSession({
    catalogue: services.layers,
    layerSource: services.fakes.layerSource,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  layersSession.connect();
  await settled();
  const layers = createDataLayersReader(layersSession).read("en-GB");
  const session = createSelectionSession({
    store: withStore ? new MemoryFeatureSelection() : NO_SELECTION_STORE,
    announce: () => harness.announce,
    messages: () => createFakeServices().messages,
    formatters: () => DEFAULT_FORMATTERS,
    now: () => NOW,
  });
  return { session, layers, reader: createFeatureSelectionReader(session) };
}

describe("createFeatureSelectionReader", () => {
  it("gives null when the host gave no store", async () => {
    const { reader, layers } = await setup(false);

    expect(reader.read(layers)).toBeNull();
  });

  it("gives the same object until the entries or the mode change", async () => {
    const { session, reader, layers } = await setup();
    const first = reader.read(layers);

    expect(reader.read(layers)).toBe(first);
    session.setSelecting(true);

    const after = reader.read(layers);
    expect(after).not.toBe(first);
    expect(after).toMatchObject({ selecting: true, limit: session.limit });
  });

  it("hands on the session's own actions and limit, not copies", async () => {
    const { session, reader, layers } = await setup();

    const read = reader.read(layers);

    expect(read).not.toBeNull();
    expect(read?.limit).toBe(session.limit);
    for (const name of [
      "setSelecting",
      "toggle",
      "add",
      "remove",
      "clear",
    ] as const) {
      expect(read?.[name], name).toBe(session[name]);
    }
  });

  it("gives the session the layers once, and again only when they or the catalogue's readiness change", async () => {
    const { session, reader, layers } = await setup();
    const setLayers = vi.spyOn(session, "setLayers");

    reader.follow(layers);
    reader.follow(layers);
    expect(setLayers).toHaveBeenCalledTimes(1);

    reader.follow({ ...layers, layers: [...layers.layers] });
    expect(setLayers).toHaveBeenCalledTimes(2);

    const loading = { ...layers.catalogue, status: "loading" } as const;
    const states = [...layers.layers];
    reader.follow({ ...layers, layers: states, catalogue: loading });
    reader.follow({ ...layers, layers: states, catalogue: loading });
    expect(setLayers).toHaveBeenCalledTimes(3);
  });

  it("never connects the session", async () => {
    const { session, reader, layers } = await setup();
    const connect = vi.spyOn(session, "connect");

    reader.read(layers);
    reader.follow(layers);

    expect(connect).not.toHaveBeenCalled();
  });
});
