// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  EN_US_CATALOG,
  FakeMessageCatalog,
  type LatLng,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createDrawReader, type DrawReaderInputs } from "./drawReader";
import { createDrawSession } from "./drawSession";

const SQUARE: readonly LatLng[] = [
  { lat: 0, lng: 0 },
  { lat: 0, lng: 1 },
  { lat: 1, lng: 1 },
  { lat: 1, lng: 0 },
];

function setup() {
  const fakes = createFakeServices();
  const inputs: DrawReaderInputs = {
    units: "metric",
    active: true,
    projection: "flat",
    messages: fakes.messages,
  };
  const session = createDrawSession({
    messages: () => fakes.messages,
    units: () => "metric",
    announce: () => () => undefined,
    active: () => true,
    getAdapter: () => null,
    projection: () => "flat",
    fileSaver: () => fakes.fileSaver,
    clipboard: () => fakes.clipboard,
    url: () => fakes.url,
    fileOpener: () => fakes.fileOpener,
    linkedShapes: () => undefined,
    linkState: () => ({}),
  });
  return { session, inputs, reader: createDrawReader(session) };
}

describe("createDrawReader", () => {
  it("gives the same object until the session or an input changes", () => {
    const { session, reader, inputs } = setup();
    const first = reader.read(inputs);

    expect(reader.read(inputs)).toBe(first);
    session.addPoint(SQUARE[0] as LatLng);

    expect(reader.read(inputs)).not.toBe(first);
    expect(reader.read({ ...inputs, units: "imperial" })).not.toBe(first);
  });

  it("gives a new object for another catalog, which words the status", () => {
    const { reader, inputs } = setup();
    const first = reader.read(inputs);

    expect(
      reader.read({
        ...inputs,
        messages: new FakeMessageCatalog({ language: "af" }),
      }),
    ).not.toBe(first);
  });

  it("says what is drawn: the line of status, and that nothing can be undone yet", () => {
    const { reader, inputs } = setup();

    expect(reader.read(inputs)).toMatchObject({
      status: EN_US_CATALOG["tools.draw.status.empty"],
      canUndo: false,
      canRedo: false,
      measure: "",
      issue: null,
    });
  });

  it("says a shape is being drawn, and measures a finished one in the units asked for", () => {
    const { session, reader, inputs } = setup();
    session.setMode("polygon");
    for (const point of SQUARE) {
      session.addPoint(point);
    }
    expect(reader.read(inputs).status).toBe("Area 1, 4 points");
    expect(reader.read(inputs).canUndo).toBe(true);

    session.finish();

    const metric = reader.read(inputs);
    expect(metric.shapes).toHaveLength(1);
    expect(metric.measure).toMatch(/km/);
    expect(reader.read({ ...inputs, units: "imperial" }).measure).toMatch(/mi/);
  });

  it("offers handles only while the tool is open, and keeps them while nothing about them moved", () => {
    const { session, reader, inputs } = setup();
    session.setMode("polygon");
    for (const point of SQUARE) {
      session.addPoint(point);
    }
    session.finish();
    session.select(session.getSnapshot().state.shapes[0]?.id ?? "", 0);

    const open = reader.read(inputs);
    expect(open.handles.length).toBeGreaterThan(0);
    expect(reader.read({ ...inputs, units: "imperial" }).handles).toBe(
      open.handles,
    );
    expect(reader.read({ ...inputs, active: false }).handles).toEqual([]);
  });

  it("never starts the session", () => {
    const { session, reader, inputs } = setup();
    const start = vi.spyOn(session, "start");

    reader.read(inputs);

    expect(start).not.toHaveBeenCalled();
  });
});
