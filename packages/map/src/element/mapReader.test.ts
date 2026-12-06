// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createMapReader, type MapReaderInputs } from "./mapReader";

const HITS = [
  { layerId: "feed", featureId: "a" },
  { layerId: "feed", featureId: "b" },
];

function adapterOf(hits: readonly unknown[]) {
  return {
    featuresAt: vi.fn(() => hits),
    project: vi.fn(() => ({ x: 5, y: 6 })),
    getView: () => ({ center: { lat: 1, lng: 2 }, zoom: 9, bearing: 0 }),
  } as unknown as MapAdapter;
}

function inputs(own: Partial<MapReaderInputs> = {}) {
  const layers = {
    identifyAt: vi.fn(async () => ({ asked: 1, found: 2 })),
    choose: vi.fn(),
    cancelIdentify: vi.fn(() => true),
  };
  const all: MapReaderInputs = {
    announce: vi.fn(),
    measure: { addPoint: vi.fn(), clear: vi.fn() },
    draw: { onMapClick: vi.fn(), discardDraft: vi.fn() },
    directions: { addStop: vi.fn() },
    layers,
    adapter: adapterOf(HITS),
    identifies: true,
    freeCentre: () => null,
    ...own,
  };
  return { all, layers, reader: createMapReader(all) };
}

describe("createMapReader", () => {
  it("lends the announcer and the tools it is given, as they are", () => {
    const { all, reader } = inputs();

    expect(reader.announce).toBe(all.announce);
    expect(reader.measurement.addPoint).toBe(all.measure.addPoint);
    expect(reader.measurement.clear).toBe(all.measure.clear);
    expect(reader.drawing.onMapClick).toBe(all.draw.onMapClick);
    expect(reader.drawing.discardDraft).toBe(all.draw.discardDraft);
    expect(reader.directions.addStop).toBe(all.directions.addStop);
    expect(reader.freeCentre).toBe(all.freeCentre);
  });

  it("counts the features drawn at a pixel, and none when the map does not identify", () => {
    expect(inputs().reader.identification.drawnAt({ x: 1, y: 2 })).toBe(2);
    expect(
      inputs({ identifies: false }).reader.identification.drawnAt({
        x: 1,
        y: 2,
      }),
    ).toBe(0);
    expect(
      inputs({ adapter: null }).reader.identification.drawnAt({ x: 1, y: 2 }),
    ).toBe(0);
  });

  it("opens what is drawn at the centre, focusing it, and says how many there were", () => {
    const { layers, all, reader } = inputs();

    expect(reader.identification.openDrawnAtCentre()).toBe(2);

    expect(all.adapter?.featuresAt).toHaveBeenCalledWith({ x: 5, y: 6 });
    expect(layers.choose).toHaveBeenCalledWith(HITS, { focus: true });
  });

  it("opens nothing at the centre when nothing is drawn there, or the map cannot identify", () => {
    const empty = inputs({ adapter: adapterOf([]) });
    expect(empty.reader.identification.openDrawnAtCentre()).toBe(0);
    expect(empty.layers.choose).not.toHaveBeenCalled();

    const off = inputs({ identifies: false });
    expect(off.reader.identification.openDrawnAtCentre()).toBe(0);
    expect(off.layers.choose).not.toHaveBeenCalled();
    expect(
      inputs({ adapter: null }).reader.identification.openDrawnAtCentre(),
    ).toBe(0);
  });

  it("looks up a place at the map's zoom, focusing the result", async () => {
    const { layers, reader } = inputs();
    const place = { lat: 3, lng: 4 };

    await expect(reader.identification.lookUp(place)).resolves.toEqual({
      asked: 1,
      found: 2,
    });

    expect(layers.identifyAt).toHaveBeenCalledWith(
      { latlng: place, zoom: 9 },
      { focus: true },
    );
  });

  it("asks no one for a place when the map cannot identify or has no engine", async () => {
    for (const own of [{ identifies: false }, { adapter: null }]) {
      const { layers, reader } = inputs(own);
      await expect(
        reader.identification.lookUp({ lat: 3, lng: 4 }),
      ).resolves.toBeNull();
      expect(layers.identifyAt).not.toHaveBeenCalled();
    }
  });

  it("ends a lookup through the layers' cancel", () => {
    const { layers, reader } = inputs();

    expect(reader.identification.cancel()).toBe(true);
    expect(layers.cancelIdentify).toHaveBeenCalledOnce();
  });
});
