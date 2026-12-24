// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  type DrawShape,
  editHandlesFor,
  encodeShapes,
  FakeMapAdapter,
  FakeMapHost,
  FakeMessageCatalog,
  type FakeServices,
  formatMessage,
  type LatLng,
  MAX_DRAWING_SHAPES,
  type MapAdapter,
  measurePolygonArea,
  measureShape,
  type UnitSystem,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  createDrawSession,
  DRAW_ANNOUNCE_DELAY_MS,
  type DrawSessionInputs,
} from "./drawSession";

const CENTER: LatLng = { lat: 48.8566, lng: 2.3522 };
const p = (lng: number, lat: number): LatLng => ({ lat, lng });
const TRIANGLE = [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)];

const OPTIONS = {
  basemap: {
    id: "x",
    name: "X",
    source: { kind: "vector", styleUrl: "https://x.test/style" },
    minZoom: 0,
    maxZoom: 20,
    thumbnail: "",
    attribution: [],
    appearance: "light",
  } as const,
  reducedMotion: true,
  view: { center: CENTER, zoom: 14, bearing: 0 },
};

interface Spoken {
  readonly text: string;
  readonly priority: string | undefined;
}

/** What a test can change after the session is made, as a caller would between renders. */
interface Live {
  units: UnitSystem;
  active: boolean;
  adapter: MapAdapter | null;
  projection: "flat" | "globe";
  messages: FakeServices["messages"];
  announce: Announce;
}

interface Options {
  readonly services?: FakeServices;
  readonly inputs?: Partial<DrawSessionInputs>;
  readonly started?: boolean;
  /** Leave the mode the session opens in (a line), instead of drawing areas. */
  readonly openingMode?: boolean;
}

async function setup({
  services,
  inputs,
  started = true,
  openingMode = false,
}: Options = {}) {
  const fakes = services ?? createFakeServices();
  const adapter = new FakeMapAdapter();
  await adapter.mount(new FakeMapHost(), OPTIONS);
  const spoken: Spoken[] = [];
  const live: Live = {
    units: "metric",
    active: true,
    adapter,
    projection: "flat",
    messages: fakes.messages,
    announce: (said, options) => {
      spoken.push({
        text:
          typeof said === "string" ? said : formatMessage(live.messages, said),
        priority: options?.priority,
      });
    },
  };
  const session = createDrawSession({
    messages: () => live.messages,
    units: () => live.units,
    announce: () => live.announce,
    active: () => live.active,
    getAdapter: () => live.adapter,
    projection: () => live.projection,
    fileSaver: () => fakes.fileSaver,
    clipboard: () => fakes.clipboard,
    url: () => fakes.url,
    fileOpener: () => fakes.fileOpener,
    linkedShapes: () => undefined,
    linkState: () => ({}),
    ...inputs,
  });
  const stop = started ? session.start() : () => {};
  if (started && !openingMode) {
    session.setMode("polygon");
  }
  const snap = () => session.getSnapshot();
  const shapes = () => snap().state.shapes;
  const draw = (points: readonly LatLng[]) => {
    for (const point of points) {
      session.addPoint(point);
    }
  };
  return {
    session,
    services: fakes,
    adapter,
    live,
    spoken,
    stop,
    snap,
    shapes,
    draw,
  };
}

type Rig = Awaited<ReturnType<typeof setup>>;

async function drawTriangle(rig: Rig) {
  rig.draw(TRIANGLE);
  rig.session.finish();
  await settle();
  rig.spoken.length = 0;
}

async function settle(ms = DRAW_ANNOUNCE_DELAY_MS) {
  await vi.advanceTimersByTimeAsync(ms);
}

function key(name: string) {
  return {
    key: name,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
  } as const;
}

function expectNear(actual: LatLng | undefined, expected: LatLng) {
  expect(actual?.lat).toBeCloseTo(expected.lat, 6);
  expect(actual?.lng).toBeCloseTo(expected.lng, 6);
}

describe("createDrawSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("reading it", () => {
    it("starts empty in line mode with nothing to report", async () => {
      const { snap } = await setup({ openingMode: true });
      expect(snap().state.shapes).toEqual([]);
      expect(snap().state.mode).toBe("line");
      expect(snap().hoveredHandle).toBeNull();
      expect(snap().feedback).toBeNull();
      expect(snap().importFeedback).toBeNull();
      expect(snap().wktAxisOrder).toBe("lng-lat");
    });

    it("returns the same snapshot until something changes", async () => {
      const { session, snap } = await setup();
      const first = snap();
      expect(session.getSnapshot()).toBe(first);
      session.addPoint(TRIANGLE[0] as LatLng);
      expect(snap()).not.toBe(first);
    });

    it("keeps the snapshot and calls no listener for an action that changes nothing", async () => {
      const { session, snap } = await setup();
      const listener = vi.fn();
      session.subscribe(listener);
      const first = snap();
      session.undo();
      session.redo();
      session.finish();
      session.cancel();
      session.deselect();
      session.discardDraft();
      expect(snap()).toBe(first);
      expect(listener).not.toHaveBeenCalled();
    });

    it("calls each listener after a change, and stops calling one that has left", async () => {
      const { session } = await setup();
      const kept = vi.fn();
      const left = vi.fn();
      session.subscribe(kept);
      const leave = session.subscribe(left);
      expect(kept).not.toHaveBeenCalled();
      session.addPoint(TRIANGLE[0] as LatLng);
      expect(kept).toHaveBeenCalledTimes(1);
      expect(left).toHaveBeenCalledTimes(1);
      leave();
      session.addPoint(TRIANGLE[1] as LatLng);
      expect(kept).toHaveBeenCalledTimes(2);
      expect(left).toHaveBeenCalledTimes(1);
    });

    it("lets a listener leave while it is being called", async () => {
      const { session } = await setup();
      const second = vi.fn();
      const leaveFirst = session.subscribe(() => leaveFirst());
      session.subscribe(second);
      session.addPoint(TRIANGLE[0] as LatLng);
      expect(second).toHaveBeenCalledTimes(1);
    });

    it("does not call a listener that was added while the others were being called", async () => {
      const { session } = await setup();
      const late = vi.fn();
      let added = false;
      session.subscribe(() => {
        if (!added) {
          added = true;
          session.subscribe(late);
        }
      });
      session.addPoint(TRIANGLE[0] as LatLng);
      expect(late).not.toHaveBeenCalled();
      session.addPoint(TRIANGLE[1] as LatLng);
      expect(late).toHaveBeenCalledTimes(1);
    });

    it("does nothing when it is made, so a session that is never started leaves nothing behind", async () => {
      const rig = await setup({ started: false });
      expect(vi.getTimerCount()).toBe(0);
      rig.draw(TRIANGLE);
      expect(vi.getTimerCount()).toBe(0);
      await settle();
      expect(rig.spoken).toEqual([]);
    });
  });

  describe("drawing", () => {
    it("draws a polygon and finishes it", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      expect(rig.shapes()[0]?.done).toBe(false);
      expect(rig.shapes()[0]?.vertices).toHaveLength(3);
      rig.session.finish();
      expect(rig.shapes()[0]?.done).toBe(true);
    });

    it("refuses to finish a shape with too few points, keeps it open and says so assertively", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE.slice(0, 2));
      await settle();
      rig.spoken.length = 0;
      rig.session.finish();
      expect(rig.shapes()[0]?.done).toBe(false);
      expect(rig.snap().state.lastEvent).toEqual({
        type: "rejected",
        issue: "too-few-vertices",
      });
      await settle();
      expect(rig.spoken).toEqual([
        {
          text: expect.stringContaining("Not enough points"),
          priority: "assertive",
        },
      ]);
    });

    it("adds a point at the map center, or moves the selected vertex there", async () => {
      const rig = await setup();
      rig.session.placeAtCenter();
      expectNear(rig.shapes()[0]?.vertices[0], CENTER);
      rig.draw([p(2.36, 48.85), p(2.35, 48.86)]);
      rig.session.finish();
      rig.session.select(rig.shapes()[0]?.id ?? "", 1);
      rig.adapter.setView({ center: p(2.5, 48.9) });
      rig.session.placeAtCenter();
      expect(rig.shapes()[0]?.vertices[1]?.lng).toBeCloseTo(2.5, 4);
      expect(rig.shapes()[0]?.vertices).toHaveLength(3);
    });

    it("places nothing at the center when there is no map", async () => {
      const rig = await setup();
      rig.live.adapter = null;
      rig.session.placeAtCenter();
      rig.session.insertAtCenter();
      expect(rig.shapes()).toEqual([]);
    });

    it("switches mode, and says nothing for it", async () => {
      const rig = await setup();
      rig.session.setMode("circle");
      expect(rig.snap().state.mode).toBe("circle");
      await settle();
      expect(rig.spoken).toEqual([]);
    });

    it("drops the shape being drawn when the mode changes, as one undo step", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE.slice(0, 2));
      rig.session.setMode("line");
      expect(rig.shapes()).toEqual([]);
      expect(rig.snap().state.mode).toBe("line");
      await settle();
      expect(rig.spoken.at(-1)?.text).toBe("Discarded the unfinished area.");
      rig.session.undo();
      expect(rig.shapes()[0]?.vertices).toHaveLength(2);
    });

    it("sets a circle's radius from the second point", async () => {
      const rig = await setup();
      rig.session.setMode("circle");
      rig.draw([CENTER, p(2.3622, 48.8566)]);
      expect(rig.shapes()[0]?.radiusMeters).toBeGreaterThan(500);
    });

    it("cancels the shape being drawn and says it was discarded", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      await settle();
      rig.spoken.length = 0;
      rig.session.cancel();
      expect(rig.shapes()).toEqual([]);
      await settle();
      expect(rig.spoken).toEqual([
        { text: "Discarded the unfinished area.", priority: "polite" },
      ]);
    });

    it("discards an unfinished shape, and does nothing when none is open", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      rig.session.discardDraft();
      expect(rig.shapes()).toEqual([]);
      const before = rig.snap();
      rig.session.discardDraft();
      expect(rig.snap()).toBe(before);
    });

    it("keeps a finished shape when a draft is discarded", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.discardDraft();
      expect(rig.shapes()).toHaveLength(1);
    });

    it("names new shapes in the catalog that is current when they are drawn", async () => {
      const af = new FakeMessageCatalog({
        language: "af",
        overrides: { "draw.shapeLabel.polygon": "Veelhoek {serial}" },
      });
      const rig = await setup();
      rig.live.messages = af;
      rig.draw(TRIANGLE);
      rig.session.finish();
      expect(rig.shapes()[0]?.label).toBe("Veelhoek 1");
      rig.live.messages = rig.services.messages;
      rig.draw([p(3, 3)]);
      expect(rig.shapes()[1]?.label).toBe("Area 2");
    });
  });

  describe("undo and redo", () => {
    it("steps back and forward", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE.slice(0, 2));
      rig.session.undo();
      expect(rig.shapes()[0]?.vertices).toHaveLength(1);
      expect(rig.snap().state.future).toHaveLength(1);
      rig.session.redo();
      expect(rig.shapes()[0]?.vertices).toHaveLength(2);
    });

    it("stops at the start, where undo changes nothing and says nothing more", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE.slice(0, 1));
      rig.session.undo();
      expect(rig.shapes()).toEqual([]);
      const before = rig.snap();
      rig.session.undo();
      expect(rig.snap()).toBe(before);
      rig.session.redo();
      rig.session.redo();
      expect(rig.shapes()[0]?.vertices).toHaveLength(1);
    });

    it("announces undone and redone", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE.slice(0, 2));
      await settle();
      rig.spoken.length = 0;
      rig.session.undo();
      await settle();
      rig.session.redo();
      await settle();
      expect(rig.spoken.map((line) => line.text)).toEqual([
        "Undone.",
        expect.stringMatching(/^Redone/),
      ]);
    });
  });

  describe("editing with the keyboard", () => {
    async function withSelectedVertex() {
      const rig = await setup();
      await drawTriangle(rig);
      const id = rig.shapes()[0]?.id ?? "";
      rig.session.select(id, 0);
      return { rig, id };
    }

    it("nudges the selected vertex by screen pixels, in one undo step", async () => {
      const { rig } = await withSelectedVertex();
      const x = () =>
        rig.adapter.project(rig.shapes()[0]?.vertices[0] as LatLng);
      const before = x();
      rig.session.nudge(8, 0);
      rig.session.nudge(8, 0);
      expect(x().x - before.x).toBeCloseTo(16, 1);
      expect(x().y - before.y).toBeCloseTo(0, 1);
      rig.session.undo();
      expect(x().x - before.x).toBeCloseTo(0, 1);
    });

    it("nudges nothing without a selected vertex or a map", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.nudge(8, 0);
      expect(rig.shapes()[0]?.vertices[0]).toEqual(TRIANGLE[0]);
      rig.session.select(rig.shapes()[0]?.id ?? "", 0);
      rig.live.adapter = null;
      rig.session.nudge(8, 0);
      expect(rig.shapes()[0]?.vertices[0]).toEqual(TRIANGLE[0]);
    });

    it("steps through vertices, inserts one at the map center and removes one", async () => {
      const { rig } = await withSelectedVertex();
      rig.session.stepVertex(1);
      expect(rig.snap().state.selection?.vertex).toBe(1);
      rig.session.insertAtCenter();
      expect(rig.shapes()[0]?.vertices).toHaveLength(4);
      expectNear(rig.shapes()[0]?.vertices[2], CENTER);
      rig.session.removeVertex();
      expect(rig.shapes()[0]?.vertices).toHaveLength(3);
    });

    it("inserts and removes nothing without a selected vertex", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.deselect();
      rig.session.insertAtCenter();
      rig.session.removeVertex();
      rig.session.moveSelectedTo(CENTER);
      expect(rig.shapes()[0]?.vertices).toEqual(TRIANGLE);
    });

    it("runs a key press as a command: Enter finishes, arrows nudge, Space places", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      expect(rig.session.keyCommand(key("Enter"))).toBe(true);
      expect(rig.shapes()[0]?.done).toBe(true);
      rig.session.select(rig.shapes()[0]?.id ?? "", 1);
      const before = rig.shapes()[0]?.vertices[1] as LatLng;
      expect(rig.session.keyCommand(key("ArrowRight"))).toBe(true);
      expect(rig.shapes()[0]?.vertices[1]?.lng).toBeGreaterThan(before.lng);
      rig.session.deselect();
      expect(rig.session.keyCommand(key(" "))).toBe(true);
      expect(rig.shapes()).toHaveLength(2);
      expectNear(rig.shapes()[1]?.vertices[0], CENTER);
    });

    it("leaves a key that is not a command to the caller", async () => {
      const rig = await setup();
      const before = rig.snap();
      expect(rig.session.keyCommand(key("q"))).toBe(false);
      expect(rig.snap()).toBe(before);
    });

    it("ignores every key and click while the tool is not open", async () => {
      const rig = await setup();
      rig.live.active = false;
      expect(rig.session.keyCommand(key("Enter"))).toBe(false);
      expect(rig.session.keyCommand(key(" "))).toBe(false);
      rig.session.onMapClick({
        position: CENTER,
        point: rig.adapter.project(CENTER),
      });
      expect(rig.shapes()).toEqual([]);
    });
  });

  describe("pointer", () => {
    const click = (rig: Rig, latlng: LatLng) =>
      rig.session.onMapClick({
        position: latlng,
        point: rig.adapter.project(latlng),
      });

    it("starts a shape on a click and adds to it on the next", async () => {
      const rig = await setup();
      click(rig, TRIANGLE[0] as LatLng);
      click(rig, TRIANGLE[1] as LatLng);
      expect(rig.shapes()[0]?.vertices).toHaveLength(2);
    });

    it("selects a finished shape by its edge but starts a new one inside it", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.deselect();
      click(rig, p(2.355, 48.85));
      expect(rig.snap().state.selection?.shapeId).toBe(rig.shapes()[0]?.id);
      expect(rig.shapes()).toHaveLength(1);
      rig.session.deselect();
      click(rig, p(2.3535, 48.8535));
      expect(rig.shapes()).toHaveLength(2);
    });

    it("picks a shape within 12 pixels of its edge and not beyond", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      const edge = rig.adapter.project(p(2.355, 48.85));
      // Below the bottom edge, outside the polygon, so only the edge can pick it.
      const below = (pixels: number) =>
        rig.adapter.unproject({ x: edge.x, y: edge.y + pixels });
      rig.session.deselect();
      click(rig, below(11));
      expect(rig.snap().state.selection?.shapeId).toBe(rig.shapes()[0]?.id);
      expect(rig.shapes()).toHaveLength(1);
      rig.session.deselect();
      click(rig, below(13));
      expect(rig.shapes()).toHaveLength(2);
    });

    it("adds to the shape being drawn instead of picking another, even on an edge", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.deselect();
      click(rig, p(3, 3));
      click(rig, p(2.355, 48.85));
      expect(rig.shapes()).toHaveLength(2);
      expect(rig.shapes()[1]?.vertices).toHaveLength(2);
    });

    it("adds a vertex with no map to pick against", async () => {
      const rig = await setup();
      rig.live.adapter = null;
      rig.session.onMapClick({ position: CENTER, point: { x: 0, y: 0 } });
      expect(rig.shapes()).toHaveLength(1);
    });

    describe("selectAt, which works while the tool is closed", () => {
      const at = (rig: Rig, latlng: LatLng) =>
        rig.session.selectAt(rig.adapter.project(latlng));

      it("selects the shape whose edge is there, and says so", async () => {
        const rig = await setup();
        await drawTriangle(rig);
        rig.session.deselect();
        rig.live.active = false;
        expect(at(rig, p(2.355, 48.85))).toBe(true);
        expect(rig.snap().state.selection?.shapeId).toBe(rig.shapes()[0]?.id);
        expect(rig.shapes()).toHaveLength(1);
      });

      it("says no, and changes nothing, away from every edge or inside an area", async () => {
        const rig = await setup();
        await drawTriangle(rig);
        rig.session.deselect();
        rig.live.active = false;
        const before = rig.snap();
        expect(at(rig, p(2.3535, 48.8535))).toBe(false);
        expect(at(rig, p(3, 3))).toBe(false);
        expect(rig.snap()).toBe(before);
      });

      it("says no for a shape being drawn, and when there is no map", async () => {
        const rig = await setup();
        await drawTriangle(rig);
        click(rig, p(3, 3));
        expect(at(rig, p(2.355, 48.85))).toBe(false);
        rig.live.adapter = null;
        expect(rig.session.selectAt({ x: 0, y: 0 })).toBe(false);
      });
    });

    it("picks a shape on the globe projection it is shown in", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.deselect();
      rig.live.projection = "globe";
      click(rig, p(2.355, 48.85));
      expect(rig.snap().state.selection?.shapeId).toBe(rig.shapes()[0]?.id);
    });

    it("selects the one vertex of a point or a circle, and the whole of any other shape", async () => {
      const rig = await setup();
      rig.session.setMode("point");
      rig.draw([CENTER]);
      rig.session.select(rig.shapes()[0]?.id ?? "");
      expect(rig.snap().state.selection).toEqual({
        shapeId: rig.shapes()[0]?.id,
        vertex: 0,
      });
      rig.session.setMode("polygon");
      rig.draw(TRIANGLE);
      rig.session.finish();
      rig.session.select(rig.shapes()[1]?.id ?? "");
      expect(rig.snap().state.selection?.vertex).toBeNull();
      rig.session.select(rig.shapes()[1]?.id ?? "", 2);
      expect(rig.snap().state.selection?.vertex).toBe(2);
    });

    describe("dragging handles", () => {
      async function withPolygon() {
        const rig = await setup();
        await drawTriangle(rig);
        return { rig, id: rig.shapes()[0]?.id ?? "" };
      }

      const drag = (
        rig: Rig,
        id: string,
        phase: "start" | "move" | "end",
        latlng: LatLng,
        moved: boolean,
      ) => rig.session.onHandleDrag({ id, phase, position: latlng, moved });

      it("moves a vertex while it is dragged, as one undo step, and selects it", async () => {
        const { rig, id } = await withPolygon();
        const depth = rig.snap().state.past.length;
        drag(rig, `${id}:v:1`, "start", TRIANGLE[1] as LatLng, false);
        expect(rig.snap().state.selection).toEqual({ shapeId: id, vertex: 1 });
        drag(rig, `${id}:v:1`, "move", p(2.37, 48.85), true);
        drag(rig, `${id}:v:1`, "move", p(2.38, 48.85), true);
        drag(rig, `${id}:v:1`, "end", p(2.38, 48.85), true);
        expect(rig.shapes()[0]?.vertices[1]).toEqual(p(2.38, 48.85));
        expect(rig.snap().state.past).toHaveLength(depth + 1);
      });

      it("makes each drag its own undo step", async () => {
        const { rig, id } = await withPolygon();
        const depth = rig.snap().state.past.length;
        for (const lng of [2.37, 2.38]) {
          drag(rig, `${id}:v:1`, "start", TRIANGLE[1] as LatLng, false);
          drag(rig, `${id}:v:1`, "move", p(lng, 48.85), true);
          drag(rig, `${id}:v:1`, "end", p(lng, 48.85), true);
        }
        expect(rig.snap().state.past).toHaveLength(depth + 2);
      });

      it("inserts a vertex when a midpoint is dragged, and keeps dragging it", async () => {
        const { rig, id } = await withPolygon();
        const depth = rig.snap().state.past.length;
        drag(rig, `${id}:m:1`, "start", p(2.355, 48.85), false);
        drag(rig, `${id}:m:1`, "move", p(2.355, 48.84), true);
        drag(rig, `${id}:m:1`, "move", p(2.355, 48.83), true);
        drag(rig, `${id}:m:1`, "end", p(2.355, 48.83), true);
        const vertices = rig.shapes()[0]?.vertices ?? [];
        expect(vertices).toHaveLength(4);
        expect(vertices[1]).toEqual(p(2.355, 48.83));
        expect(rig.snap().state.past).toHaveLength(depth + 1);
      });

      it("makes each midpoint drag its own undo step, as a press on a midpoint selects nothing that would end the last", async () => {
        const { rig, id } = await withPolygon();
        const depth = rig.snap().state.past.length;
        drag(rig, `${id}:m:1`, "start", p(2.355, 48.85), false);
        drag(rig, `${id}:m:1`, "move", p(2.355, 48.84), true);
        drag(rig, `${id}:m:1`, "end", p(2.355, 48.84), true);
        drag(rig, `${id}:m:2`, "start", p(2.355, 48.855), false);
        drag(rig, `${id}:m:2`, "move", p(2.37, 48.855), true);
        drag(rig, `${id}:m:2`, "end", p(2.37, 48.855), true);
        expect(rig.shapes()[0]?.vertices).toHaveLength(5);
        expect(rig.snap().state.past).toHaveLength(depth + 2);
      });

      it("puts the vertex of a tap on a midpoint on the great circle when the map is a globe", async () => {
        const rig = await setup();
        rig.live.projection = "globe";
        rig.session.setMode("line");
        rig.draw([p(-0.1, 51.5), p(-74, 40.7)]);
        rig.session.finish();
        const id = rig.shapes()[0]?.id ?? "";
        const at = editHandle(rig, `${id}:m:1`, "globe");
        // London to New York bows north to 52.36 N, not the 46.1 N average.
        expectNear(at, { lat: 52.362_546, lng: -41.275_707 });
        for (const phase of ["start", "end"] as const) {
          rig.session.onHandleDrag({
            id: `${id}:m:1`,
            phase,
            position: at,
            moved: false,
          });
        }
        expectNear(rig.shapes()[0]?.vertices[1], at);
      });

      it("inserts a vertex at the midpoint on a tap, and selects it", async () => {
        const { rig, id } = await withPolygon();
        const midpoint = editHandle(rig, `${id}:m:1`);
        drag(rig, `${id}:m:1`, "start", midpoint, false);
        drag(rig, `${id}:m:1`, "end", midpoint, false);
        expect(rig.shapes()[0]?.vertices).toHaveLength(4);
        expect(rig.snap().state.selection?.vertex).toBe(1);
      });

      it("does nothing for a tap on a vertex beyond selecting it", async () => {
        const { rig, id } = await withPolygon();
        drag(rig, `${id}:v:0`, "start", TRIANGLE[0] as LatLng, false);
        const depth = rig.snap().state.past.length;
        drag(rig, `${id}:v:0`, "end", TRIANGLE[0] as LatLng, false);
        expect(rig.snap().state.past).toHaveLength(depth);
        expect(rig.shapes()[0]?.vertices).toHaveLength(3);
      });

      it("changes a circle's radius when its handle is dragged", async () => {
        const rig = await setup();
        rig.session.setMode("circle");
        rig.draw([CENTER, p(2.3622, 48.8566)]);
        const id = rig.shapes()[0]?.id ?? "";
        const before = rig.shapes()[0]?.radiusMeters ?? 0;
        drag(rig, `${id}:r`, "start", p(2.3622, 48.8566), false);
        drag(rig, `${id}:r`, "move", p(2.3822, 48.8566), true);
        drag(rig, `${id}:r`, "end", p(2.3822, 48.8566), true);
        expect(rig.shapes()[0]?.radiusMeters).toBeGreaterThan(before * 1.5);
      });

      it("ignores handle ids it does not know, and moves with no press", async () => {
        const { rig } = await withPolygon();
        const before = rig.snap();
        drag(rig, "nonsense", "start", CENTER, false);
        drag(rig, "nonsense", "move", CENTER, true);
        drag(rig, "x:v:0", "end", CENTER, true);
        expect(rig.snap()).toBe(before);
      });

      it("drops a press that has ended, so later moves do nothing", async () => {
        const { rig, id } = await withPolygon();
        drag(rig, `${id}:v:1`, "start", TRIANGLE[1] as LatLng, false);
        drag(rig, `${id}:v:1`, "end", TRIANGLE[1] as LatLng, false);
        const before = rig.snap();
        drag(rig, `${id}:v:1`, "move", p(2.4, 48.9), true);
        expect(rig.snap()).toBe(before);
      });

      it("tracks which handle the mouse is over, and does not notify for the same one", async () => {
        const rig = await setup();
        const listener = vi.fn();
        rig.session.subscribe(listener);
        rig.session.onHandleHover("a:v:0");
        expect(rig.snap().hoveredHandle).toBe("a:v:0");
        rig.session.onHandleHover("a:v:0");
        expect(listener).toHaveBeenCalledTimes(1);
        rig.session.onHandleHover(null);
        expect(rig.snap().hoveredHandle).toBeNull();
      });
    });
  });

  describe("circles by radius from the map center", () => {
    it("sets the radius to the distance to the map center, and scales it", async () => {
      const rig = await setup();
      rig.session.setMode("circle");
      rig.draw([p(2.3, 48.85), p(2.31, 48.85)]);
      rig.session.select(rig.shapes()[0]?.id ?? "");
      rig.session.setRadiusToCenter();
      const radius = rig.shapes()[0]?.radiusMeters ?? 0;
      expect(radius).toBeGreaterThan(3000);
      rig.session.scaleRadius(1.1);
      expect(rig.shapes()[0]?.radiusMeters).toBeCloseTo(radius * 1.1, 3);
      rig.session.scaleRadius(1 / 1.1);
      expect(rig.shapes()[0]?.radiusMeters).toBeCloseTo(radius, 3);
    });

    it("joins repeated scaling into one undo step", async () => {
      const rig = await setup();
      rig.session.setMode("circle");
      rig.draw([p(2.3, 48.85), p(2.31, 48.85)]);
      const radius = rig.shapes()[0]?.radiusMeters ?? 0;
      rig.session.select(rig.shapes()[0]?.id ?? "");
      rig.session.scaleRadius(1.1);
      rig.session.scaleRadius(1.1);
      rig.session.undo();
      expect(rig.shapes()[0]?.radiusMeters).toBeCloseTo(radius, 3);
    });

    it("leaves a shape that is not a circle, and a missing map, alone", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.setRadiusToCenter();
      rig.session.scaleRadius(2);
      expect(rig.shapes()[0]?.radiusMeters).toBeUndefined();
      rig.session.setMode("circle");
      rig.draw([p(2.3, 48.85), p(2.31, 48.85)]);
      const id = rig.shapes()[1]?.id ?? "";
      rig.session.select(id);
      const radius = rig.shapes()[1]?.radiusMeters;
      rig.live.adapter = null;
      rig.session.setRadiusToCenter();
      expect(rig.shapes()[1]?.radiusMeters).toBe(radius);
    });
  });

  describe("shapes", () => {
    it("deletes the selected shape, a shape by id, and clears all", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.setMode("point");
      rig.draw([CENTER]);
      expect(rig.shapes()).toHaveLength(2);
      rig.session.deleteSelected();
      expect(rig.shapes()).toHaveLength(1);
      rig.session.deleteShape(rig.shapes()[0]?.id ?? "");
      expect(rig.shapes()).toEqual([]);
      rig.session.undo();
      rig.session.clear();
      expect(rig.shapes()).toEqual([]);
    });

    it("deletes nothing when nothing is selected", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.deselect();
      rig.session.deleteSelected();
      expect(rig.shapes()).toHaveLength(1);
    });
  });

  describe("announcements", () => {
    it("announces points added with the measure, once the session is started", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      await settle();
      expect(rig.spoken.at(-1)).toEqual({
        text: expect.stringMatching(/^Point 3 added to Area 1\. Area /),
        priority: "polite",
      });
    });

    it("asks the catalog for the point and the refusal, by key", async () => {
      const rig = await setup();
      rig.draw(TRIANGLE);
      await settle();
      expect(rig.services.fakes.messages.calls).toContainEqual({
        key: "draw.vertexAddedTo",
        params: { count: 3, label: "Area 1" },
      });
    });

    it("says each event without a delay, except a moved vertex", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.undo();
      await vi.advanceTimersByTimeAsync(0);
      expect(rig.spoken).toHaveLength(1);
    });

    it("announces a moved vertex once, after the drag settles", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      const id = rig.shapes()[0]?.id ?? "";
      for (const lng of [2.351, 2.352, 2.353]) {
        rig.session.select(id, 0);
        rig.session.moveSelectedTo(p(lng, 48.85));
        await settle(DRAW_ANNOUNCE_DELAY_MS - 1);
      }
      expect(rig.spoken).toEqual([]);
      await settle(1);
      expect(rig.spoken).toHaveLength(1);
      expect(rig.spoken[0]?.text).toMatch(/^Point 1 of Area 1 moved\./);
    });

    it("lets a newer event replace one still waiting", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      const id = rig.shapes()[0]?.id ?? "";
      rig.session.select(id, 0);
      rig.session.moveSelectedTo(p(2.351, 48.85));
      rig.session.undo();
      await settle();
      expect(rig.spoken.map((line) => line.text)).toEqual(["Undone."]);
    });

    it("says nothing for a change of units or of the hovered handle alone", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.live.units = "imperial";
      rig.session.onHandleHover("a:v:0");
      await settle();
      expect(rig.spoken).toEqual([]);
    });

    it("words an announcement in the units that are current when the event happens", async () => {
      const metric = await setup();
      metric.draw(TRIANGLE);
      await settle();
      const imperial = await setup();
      imperial.live.units = "imperial";
      imperial.draw(TRIANGLE);
      await settle();
      expect(imperial.spoken.at(-1)?.text).not.toBe(metric.spoken.at(-1)?.text);
    });

    it("speaks through the announcer that is current when the timer fires", async () => {
      const rig = await setup();
      const later: Spoken[] = [];
      rig.draw(TRIANGLE.slice(0, 1));
      rig.live.announce = (said, options) => {
        later.push({
          text:
            typeof said === "string"
              ? said
              : formatMessage(rig.services.messages, said),
          priority: options?.priority,
        });
      };
      await settle();
      expect(rig.spoken).toEqual([]);
      expect(later).toHaveLength(1);
    });
  });

  describe("starting and stopping", () => {
    function linked() {
      const encoded = encodeShapes([
        {
          id: "a",
          kind: "polygon",
          label: "x",
          done: true,
          vertices: TRIANGLE,
        },
      ]);
      return () => encoded ?? "";
    }

    it("loads shapes from a link when it is made, and announces them once it is started", async () => {
      const read = vi.fn(linked());
      const rig = await setup({
        inputs: { linkedShapes: read },
        started: false,
      });
      expect(rig.shapes()).toHaveLength(1);
      expect(rig.shapes()[0]?.label).toBe("Area 1");
      expect(read).toHaveBeenCalledTimes(1);
      await settle();
      expect(rig.spoken).toEqual([]);
      rig.session.start();
      await settle();
      expect(rig.spoken).toEqual([
        { text: "1 shape loaded from the link.", priority: "polite" },
      ]);
      expect(read).toHaveBeenCalledTimes(1);
    });

    it("ignores a link value that cannot be read", async () => {
      const rig = await setup({ inputs: { linkedShapes: () => "zzzz" } });
      expect(rig.shapes()).toEqual([]);
      await settle();
      expect(rig.spoken).toEqual([]);
    });

    it("drops an announcement still waiting when it is stopped, and says it after a restart", async () => {
      const rig = await setup({
        inputs: { linkedShapes: linked() },
        started: false,
      });
      const stop = rig.session.start();
      stop();
      await settle();
      expect(rig.spoken).toEqual([]);
      rig.session.start();
      await settle();
      expect(rig.spoken).toHaveLength(1);
    });

    it("does not say again what it has already said when it is restarted", async () => {
      const rig = await setup({
        inputs: { linkedShapes: linked() },
        started: false,
      });
      const stop = rig.session.start();
      await settle();
      stop();
      rig.session.start();
      await settle();
      expect(rig.spoken).toHaveLength(1);
    });

    it("announces nothing after it is stopped", async () => {
      const rig = await setup();
      rig.stop();
      rig.draw(TRIANGLE);
      await settle();
      expect(rig.spoken).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("aborts a file picker that is open when it is stopped, and reports nothing", async () => {
      const rig = await setup();
      const done = rig.session.importFile();
      expect(rig.services.fakes.fileOpener.waiting).toBe(true);
      rig.stop();
      expect(await done).toBeNull();
      expect(rig.services.fakes.fileOpener.waiting).toBe(false);
      expect(rig.snap().importFeedback).toBeNull();
    });
  });

  describe("export", () => {
    it.each([
      ["exportGeoJson", "mapcairn-shapes.geojson", "application/geo+json"],
      ["exportCsv", "mapcairn-shapes.csv", "text/csv;charset=utf-8"],
      ["exportWkt", "mapcairn-shapes.wkt", "text/plain;charset=utf-8"],
    ] as const)(
      "%s saves %s through the file saver and says so",
      async (action, filename, mimeType) => {
        const rig = await setup();
        await drawTriangle(rig);
        await rig.session[action]();
        const file = rig.services.fakes.fileSaver.saved[0];
        expect(file?.filename).toBe(filename);
        expect(file?.mimeType).toBe(mimeType);
        expect(file?.content.length).toBeGreaterThan(0);
        expect(rig.snap().feedback).toEqual({
          kind: "success",
          text: `Saved 1 shape as ${filename}.`,
        });
        expect(rig.spoken).toEqual([
          { text: `Saved 1 shape as ${filename}.`, priority: "polite" },
        ]);
      },
    );

    it("leaves out a shape that is not finished", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.session.setMode("line");
      rig.draw([CENTER]);
      await rig.session.exportGeoJson();
      expect(
        JSON.parse(rig.services.fakes.fileSaver.saved[0]?.content ?? "{}")
          .features,
      ).toHaveLength(1);
    });

    it("reports a failed save, assertively", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      rig.services.fakes.fileSaver.failWith("failed");
      await rig.session.exportGeoJson();
      expect(rig.snap().feedback?.kind).toBe("error");
      expect(rig.spoken.at(-1)?.priority).toBe("assertive");
    });

    it("says there is nothing to export, and saves nothing", async () => {
      const rig = await setup();
      await rig.session.exportCsv();
      expect(rig.snap().feedback).toEqual({
        kind: "error",
        text: "Nothing to export yet. Finish a shape first.",
      });
      expect(rig.services.fakes.fileSaver.saved).toEqual([]);
      expect(rig.spoken).toEqual([
        {
          text: "Nothing to export yet. Finish a shape first.",
          priority: "assertive",
        },
      ]);
    });

    it("words what it reports in the catalog that is current", async () => {
      const af = new FakeMessageCatalog({
        language: "af",
        overrides: { "tools.draw.nothingToExport": "Niks om uit te voer nie." },
      });
      const rig = await setup();
      rig.live.messages = af;
      await rig.session.exportCsv();
      expect(rig.snap().feedback?.text).toBe("Niks om uit te voer nie.");
    });

    it("clears the feedback when the shapes change, and keeps it through a selection", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      await rig.session.exportGeoJson();
      rig.session.deselect();
      expect(rig.snap().feedback).not.toBeNull();
      rig.session.clear();
      expect(rig.snap().feedback).toBeNull();
    });
  });

  describe("import", () => {
    const FILE = {
      name: "shapes.geojson",
      text: JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [2.35, 48.85] },
          },
          {
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: [[2.35, 48.85]] },
          },
        ],
      }),
    };

    async function importFile(
      rig: Rig,
      file: { name: string; text: string } | null,
    ) {
      const done = rig.session.importFile();
      if (file) {
        rig.services.fakes.fileOpener.choose(file);
      } else {
        rig.services.fakes.fileOpener.cancel();
      }
      return done;
    }

    it("asks for GeoJSON, GPX, KML, CSV and WKT within the size cap, and does nothing when canceled", async () => {
      const rig = await setup();
      expect(await importFile(rig, null)).toBeNull();
      const [options] = rig.services.fakes.fileOpener.opens;
      expect(options?.accept).toEqual(
        expect.arrayContaining([".geojson", ".json", ".gpx", ".csv", ".wkt"]),
      );
      expect(options?.maxBytes).toBe(1_000_000);
      expect(rig.shapes()).toEqual([]);
      expect(rig.snap().importFeedback).toBeNull();
      expect(rig.spoken).toEqual([]);
    });

    it("adds the shapes as one undo step, selects the first, says what it held and gives their bounds", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      const bounds = await importFile(rig, FILE);
      expect(bounds).toEqual({
        south: 48.85,
        west: 2.35,
        north: 48.85,
        east: 2.35,
      });
      expect(rig.shapes().map((shape) => shape.label)).toEqual([
        "Area 1",
        "Point 1",
      ]);
      expect(rig.snap().importFeedback).toEqual({
        kind: "success",
        text: "1 shape imported. 1 skipped: 1 with too few points.",
      });
      await settle();
      expect(rig.spoken).toEqual([
        {
          text: "1 shape imported. 1 skipped: 1 with too few points.",
          priority: "polite",
        },
      ]);
      rig.session.undo();
      expect(rig.shapes()).toHaveLength(1);
    });

    it("keeps the result through its own change of shapes and clears it on the next", async () => {
      const rig = await setup();
      await drawTriangle(rig);
      await rig.session.exportCsv();
      await importFile(rig, FILE);
      expect(rig.snap().importFeedback).not.toBeNull();
      expect(rig.snap().feedback).toBeNull();
      rig.session.deselect();
      expect(rig.snap().importFeedback).not.toBeNull();
      rig.session.clear();
      expect(rig.snap().importFeedback).toBeNull();
    });

    it("says why a file gave no shapes, assertively", async () => {
      const rig = await setup();
      expect(
        await importFile(rig, { name: "a.txt", text: "hello" }),
      ).toBeNull();
      expect(rig.snap().importFeedback?.kind).toBe("error");
      expect(rig.snap().importFeedback?.text).toContain(
        "This file is not a shape file",
      );
      expect(rig.spoken.at(-1)?.priority).toBe("assertive");
      await importFile(rig, {
        name: "a.geojson",
        text: '{"type":"FeatureCollection","features":[]}',
      });
      expect(rig.snap().importFeedback?.text).toBe("The file holds no shapes.");
    });

    it("says when a file is too large, cannot be read, or cannot be opened at all", async () => {
      const rig = await setup();
      await importFile(rig, { name: "big.csv", text: "x".repeat(1_000_001) });
      expect(rig.snap().importFeedback?.text).toBe(
        "The file is larger than 1 MB. Split it into smaller files.",
      );
      rig.services.fakes.fileOpener.failWith("unreadable");
      await importFile(rig, FILE);
      expect(rig.snap().importFeedback?.text).toBe(
        "The file could not be read. Choose it again, or another file.",
      );
      rig.services.fakes.fileOpener.failWith("unsupported");
      await rig.session.importFile();
      expect(rig.snap().importFeedback?.text).toBe(
        "This browser cannot open files here.",
      );
    });

    it("treats an opener that breaks its contract as a file that cannot be read", async () => {
      const services = createFakeServices({
        fileOpener: { open: () => Promise.reject(new Error("Broken.")) },
      });
      const rig = await setup({ services });
      await rig.session.importFile();
      expect(rig.snap().importFeedback?.text).toBe(
        "The file could not be read. Choose it again, or another file.",
      );
    });

    it("refuses, whole, an import that would pass 1,000 shapes", async () => {
      const rig = await setup();
      const points = (count: number) => ({
        name: "points.geojson",
        text: JSON.stringify({
          type: "MultiPoint",
          coordinates: Array.from({ length: count }, (_, index) => [
            index / 1000,
            1,
          ]),
        }),
      });
      await importFile(rig, points(500));
      await importFile(rig, points(500));
      expect(rig.shapes()).toHaveLength(1000);
      expect(await importFile(rig, points(1))).toBeNull();
      expect(rig.shapes()).toHaveLength(1000);
      expect(rig.snap().importFeedback).toEqual({
        kind: "error",
        text: "That would make more than 1,000 shapes. Delete some shapes first.",
      });
    });

    it("does nothing without a file opener", async () => {
      const rig = await setup({ inputs: { fileOpener: () => undefined } });
      expect(await rig.session.importFile()).toBeNull();
      expect(rig.snap().importFeedback).toBeNull();
    });

    it("notes that a link carries at most 50 shapes", async () => {
      const rig = await setup();
      const coordinates = Array.from({ length: 51 }, (_, index) => [
        index / 1000,
        1,
      ]);
      await importFile(rig, {
        name: "points.geojson",
        text: JSON.stringify({ type: "MultiPoint", coordinates }),
      });
      expect(rig.snap().importFeedback?.text).toBe(
        "51 shapes imported. A link carries at most 50 shapes, so download a file to share them all.",
      );
    });

    it("counts only finished shapes toward the link's limit, not one still being drawn", async () => {
      const rig = await setup();
      rig.session.setMode("point");
      for (let index = 0; index < 48; index += 1) {
        rig.session.addPoint(p(index / 1000, 1));
      }
      rig.session.setMode("polygon");
      rig.session.addPoint(p(0.5, 2));
      expect(rig.shapes()).toHaveLength(49);
      await importFile(rig, {
        name: "points.geojson",
        text: JSON.stringify({
          type: "MultiPoint",
          coordinates: [
            [1, 1],
            [1.001, 1],
          ],
        }),
      });
      expect(rig.shapes()).toHaveLength(51);
      expect(rig.snap().importFeedback?.text).toBe("2 shapes imported.");
    });

    it("cancels a waiting import when another starts", async () => {
      const rig = await setup();
      const first = rig.session.importFile();
      const second = await importFile(rig, FILE);
      expect(await first).toBeNull();
      expect(second).not.toBeNull();
      expect(rig.shapes()).toHaveLength(1);
    });

    describe("a WKT file in the other axis order", () => {
      const SWAPPED = { name: "swapped.wkt", text: "POINT (48.85 100)" };

      it("offers to read it the other way instead of importing it", async () => {
        const rig = await setup();
        expect(await importFile(rig, SWAPPED)).toBeNull();
        expect(rig.shapes()).toEqual([]);
        expect(rig.snap().importFeedback).toEqual({
          kind: "error",
          text: expect.any(String),
          readAs: "lat-lng",
        });
        expect(rig.spoken.at(-1)?.priority).toBe("assertive");
      });

      it("reads the file it kept in the order asked for, and keeps that order", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        const bounds = rig.session.rereadImport("lat-lng");
        expect(bounds).toEqual({
          south: 48.85,
          west: 100,
          north: 48.85,
          east: 100,
        });
        expect(rig.snap().wktAxisOrder).toBe("lat-lng");
        expect(rig.shapes()).toHaveLength(1);
        expect(rig.snap().importFeedback?.kind).toBe("success");
        expect(rig.snap().importFeedback?.readAs).toBeUndefined();
      });

      it("reads the next file in the order that was kept", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        rig.session.rereadImport("lat-lng");
        await importFile(rig, { name: "again.wkt", text: "POINT (47 101)" });
        expect(rig.shapes()).toHaveLength(2);
        expect(rig.shapes()[1]?.vertices[0]).toEqual({ lat: 47, lng: 101 });
      });

      it("has no file to read again once the shapes changed", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        rig.draw([CENTER]);
        expect(rig.snap().importFeedback).toBeNull();
        expect(rig.session.rereadImport("lat-lng")).toBeNull();
        expect(rig.snap().wktAxisOrder).toBe("lat-lng");
        expect(rig.shapes()).toHaveLength(1);
      });

      it("drops the offer and the file when the order is chosen by hand", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        rig.session.setWktAxisOrder("lat-lng");
        expect(rig.snap().wktAxisOrder).toBe("lat-lng");
        expect(rig.snap().importFeedback).toBeNull();
        expect(rig.session.rereadImport("lat-lng")).toBeNull();
      });

      it("keeps a result that offers nothing when the order is chosen by hand", async () => {
        const rig = await setup();
        await importFile(rig, FILE);
        const feedback = rig.snap().importFeedback;
        rig.session.setWktAxisOrder("lat-lng");
        expect(rig.snap().importFeedback).toBe(feedback);
      });

      it("forgets the offered file when the next file gives nothing, or is refused", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        await importFile(rig, { name: "a.txt", text: "hello" });
        expect(rig.session.rereadImport("lat-lng")).toBeNull();
        expect(rig.shapes()).toEqual([]);
        rig.session.setWktAxisOrder("lng-lat");

        const points = {
          name: "points.geojson",
          text: JSON.stringify({
            type: "MultiPoint",
            coordinates: Array.from({ length: 500 }, (_, index) => [
              index / 1000,
              1,
            ]),
          }),
        };
        await importFile(rig, points);
        await importFile(rig, points);
        await importFile(rig, SWAPPED);
        await importFile(rig, points);
        expect(rig.snap().importFeedback?.text).toContain("1,000 shapes");
        expect(rig.session.rereadImport("lat-lng")).toBeNull();
        expect(rig.shapes()).toHaveLength(1000);
      });

      it("does not notify twice when it is read again in the order already in use", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        const listener = vi.fn();
        rig.session.subscribe(listener);
        expect(rig.session.rereadImport("lng-lat")).toBeNull();
        expect(listener).toHaveBeenCalledTimes(1);
      });

      it("forgets the offered file when the next file cannot be opened", async () => {
        const rig = await setup();
        await importFile(rig, SWAPPED);
        rig.services.fakes.fileOpener.failWith("unsupported");
        await rig.session.importFile();
        expect(rig.session.rereadImport("lat-lng")).toBeNull();
      });
    });
  });

  describe("sharing", () => {
    it("copies a link that carries the shapes and what the map shows, whatever the address holds", async () => {
      const view = { center: { lat: 1, lng: 2 }, zoom: 5, bearing: 0 };
      const rig = await setup({
        inputs: { linkState: () => ({ view, basemapId: "dark" }) },
      });
      rig.services.fakes.url.write({ basemapId: "positron" });
      await drawTriangle(rig);
      await rig.session.copyLink();
      const link = rig.services.fakes.clipboard.written[0] ?? "";
      expect(link).toContain("#map=5.00/1.00000/2.00000&basemap=dark&shapes=");
      expect(rig.snap().feedback).toEqual({
        kind: "success",
        text: "Link copied.",
      });
      expect(rig.services.fakes.url.read().shapes).toBeUndefined();
    });

    it("says when there is nothing to share, when it is too big and when the copy fails", async () => {
      const empty = await setup();
      await empty.session.copyLink();
      expect(empty.snap().feedback?.text).toBe(
        "Nothing to share yet. Finish a shape first.",
      );

      const big = await setup();
      for (let index = 0; index < 51; index += 1) {
        big.session.setMode("point");
        big.session.addPoint(p(index * 0.001, 1));
      }
      await big.session.copyLink();
      expect(big.snap().feedback?.text).toContain("Too many shapes");
      expect(big.services.fakes.clipboard.written).toEqual([]);

      const failing = await setup();
      failing.services.fakes.clipboard.failWith("denied");
      await drawTriangle(failing);
      await failing.session.copyLink();
      expect(failing.snap().feedback?.kind).toBe("error");
      expect(failing.spoken.at(-1)?.priority).toBe("assertive");
    });

    describe("a circle under a meter", () => {
      function drawTinyCircle(rig: Rig) {
        rig.session.setMode("circle");
        rig.draw([CENTER, p(CENTER.lng + 0.0000095, CENTER.lat)]);
      }

      it("is left out of the link and the person is told, with the rest copied", async () => {
        const rig = await setup();
        await drawTriangle(rig);
        drawTinyCircle(rig);
        expect(rig.shapes()).toHaveLength(2);
        await rig.session.copyLink();
        expect(rig.snap().feedback).toEqual({
          kind: "success",
          text: "Link copied. 1 shape is too small for a link and was left out. Export a file to keep it.",
        });
      });

      it("copies nothing and says why when every shape is too small", async () => {
        const rig = await setup();
        drawTinyCircle(rig);
        await rig.session.copyLink();
        expect(rig.services.fakes.clipboard.written).toEqual([]);
        expect(rig.snap().feedback).toEqual({
          kind: "error",
          text: "Nothing to copy: 1 shape is too small for a link. Export a file instead.",
        });
      });
    });
  });
});

describe("createDrawSession showPoints", () => {
  const LINE = [p(2.35, 48.85), p(2.36, 48.85), p(2.36, 48.86)];
  const BOW_TIE = [
    p(2.35, 48.85),
    p(2.36, 48.86),
    p(2.36, 48.85),
    p(2.35, 48.86),
  ];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens in the mode with no shape for an empty list", async () => {
    const { session, snap } = await setup();
    session.showPoints("line", []);
    expect(snap().state.mode).toBe("line");
    expect(snap().state.shapes).toEqual([]);
    session.showPoints("polygon", []);
    expect(snap().state.mode).toBe("polygon");
    expect(snap().state.shapes).toEqual([]);
  });

  it("shows one point as an unfinished line of one point, with no measure", async () => {
    const { session, shapes } = await setup();
    session.showPoints("line", [p(2.35, 48.85)]);
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]).toMatchObject({ kind: "line", done: false });
    expect(shapes()[0]?.vertices).toHaveLength(1);
    expect(measureShape(shapes()[0] as DrawShape)).toEqual({
      areaSquareMeters: null,
      lengthMeters: null,
    });
  });

  it("drops the person's own unfinished line that is not yet valid, and keeps only the shown one", async () => {
    const { session, shapes } = await setup();
    session.setMode("line");
    session.addPoint(p(3, 3));
    session.showPoints("line", LINE.slice(0, 2));
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]?.vertices).toHaveLength(2);
  });

  it("shows two points of an area as an outline with a length and no area", async () => {
    const { session, shapes } = await setup();
    session.showPoints("polygon", LINE.slice(0, 2));
    expect(shapes()[0]).toMatchObject({ kind: "polygon", done: false });
    const measure = measureShape(shapes()[0] as DrawShape);
    expect(measure.areaSquareMeters).toBeNull();
    expect(measure.lengthMeters).toBeGreaterThan(0);
  });

  it("shows a crossed outline with its area, which Finish refuses and keeps", async () => {
    const { session, shapes, snap } = await setup();
    session.showPoints("polygon", BOW_TIE);
    const shape = shapes()[0] as DrawShape;
    expect(shape.vertices).toHaveLength(4);
    expect(measureShape(shape).areaSquareMeters).toBe(
      measurePolygonArea(BOW_TIE.map((at) => [at.lng, at.lat])),
    );
    session.finish();
    expect(snap().state.lastEvent).toMatchObject({ type: "rejected" });
    expect(shapes()[0]).toMatchObject({ done: false });
    expect(shapes()[0]?.vertices).toHaveLength(4);
  });

  it("adds no shape when the drawing is full", async () => {
    const { session, shapes, snap } = await setup();
    session.setMode("point");
    for (let index = 0; index < MAX_DRAWING_SHAPES; index += 1) {
      session.addPoint(p(index / 10_000, 1));
    }
    expect(shapes()).toHaveLength(MAX_DRAWING_SHAPES);
    session.showPoints("line", LINE);
    expect(shapes()).toHaveLength(MAX_DRAWING_SHAPES);
    expect(snap().state.lastEvent).toEqual({
      type: "rejected",
      issue: "drawing-full",
    });
  });

  it("replaces the unfinished shape an earlier call made, so one shape is left", async () => {
    const { session, shapes } = await setup();
    session.showPoints("line", LINE);
    session.showPoints("polygon", BOW_TIE);
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]).toMatchObject({ kind: "polygon", done: false });
    session.showPoints("line", LINE.slice(0, 2));
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]).toMatchObject({ kind: "line", done: false });
  });

  it("finishes a valid unfinished shape of the person's own, and keeps it", async () => {
    const { session, shapes } = await setup();
    session.setMode("line");
    session.addPoint(p(3, 3));
    session.addPoint(p(3.1, 3));
    session.showPoints("polygon", TRIANGLE);
    expect(shapes()).toHaveLength(2);
    expect(shapes()[0]).toMatchObject({ kind: "line", done: true });
    expect(shapes()[1]).toMatchObject({ kind: "polygon", done: false });
  });

  it("drops an invalid unfinished shape of the person's own", async () => {
    const { session, shapes } = await setup();
    session.setMode("line");
    session.addPoint(p(3, 3));
    session.showPoints("polygon", TRIANGLE);
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]).toMatchObject({ kind: "polygon" });
  });

  it("keeps a shape the person finished", async () => {
    const { session, shapes } = await setup();
    session.showPoints("line", LINE);
    session.finish();
    session.showPoints("line", LINE.slice(0, 2));
    expect(shapes()).toHaveLength(2);
    expect(shapes()[0]).toMatchObject({ done: true });
    expect(shapes()[1]).toMatchObject({ done: false });
  });

  it("merges a position in the same place as the one before", async () => {
    const { session, shapes } = await setup();
    session.showPoints("line", [
      LINE[0] as LatLng,
      LINE[0] as LatLng,
      LINE[1] as LatLng,
    ]);
    expect(shapes()[0]?.vertices).toHaveLength(2);
  });
});

/** The position of one of the selected shape's edit handles. */
function editHandle(
  rig: Rig,
  id: string,
  projection: "flat" | "globe" = "flat",
): LatLng {
  const { shapes, selection } = rig.snap().state;
  const found = editHandlesFor(shapes, selection, projection).find(
    (handle) => handle.id === id,
  );
  return found?.position as LatLng;
}

describe("createDrawSession announcing a draft that is dropped", () => {
  const LINE = [p(2.35, 48.85), p(2.36, 48.85)];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says once that an unfinished shape that is not yet valid was discarded when Draw is left", async () => {
    const rig = await setup();
    rig.draw(TRIANGLE.slice(0, 2));
    await settle();
    rig.spoken.length = 0;
    rig.session.discardDraft();
    await settle();
    expect(rig.spoken).toEqual([
      { text: "Discarded the unfinished area.", priority: "polite" },
    ]);
  });

  it("says the same for an unfinished shape that is already valid, because leaving Draw drops it, not finishes it", async () => {
    const rig = await setup();
    rig.draw(TRIANGLE);
    await settle();
    rig.spoken.length = 0;
    rig.session.discardDraft();
    await settle();
    expect(rig.shapes()).toEqual([]);
    expect(rig.spoken).toEqual([
      { text: "Discarded the unfinished area.", priority: "polite" },
    ]);
  });

  it("says nothing when Draw is left with no unfinished shape", async () => {
    const rig = await setup();
    await drawTriangle(rig);
    rig.session.discardDraft();
    await settle();
    expect(rig.spoken).toEqual([]);
  });

  it.each([
    ["not yet valid", TRIANGLE.slice(0, 2), 0],
    ["valid", TRIANGLE, 1],
  ])(
    "gives one announcement, the shown shape's, when showPoints replaces the person's own unfinished shape that is %s",
    async (_name, own, kept) => {
      const rig = await setup();
      rig.draw(own);
      await settle();
      rig.spoken.length = 0;
      rig.session.showPoints("line", LINE);
      await settle();
      expect(rig.shapes().filter((shape) => shape.done)).toHaveLength(kept);
      expect(rig.spoken).toEqual([
        {
          text: "Point 2 added to Line 1. Length 732 meters.",
          priority: "polite",
        },
      ]);
    },
  );
});
