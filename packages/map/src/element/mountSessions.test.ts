// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  createMessageStore,
  DEFAULT_FAKE_FIX,
  encodeShapes,
  FakeMapAdapter,
  FakeMapHost,
  FakeMessageCatalogue,
  type LatLng,
  type MapAdapter,
  type MessageStore,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DRAW_ANNOUNCE_DELAY_MS } from "../tools/DrawToolbar/drawSession";
import { MEASURE_ANNOUNCE_DELAY_MS } from "../tools/MeasureToolbar/measureSession";
import { THROTTLE_MS } from "../ui/LiveRegion/announcer";
import {
  createMountSessions,
  type MountDrawInputs,
  type MountSessions,
} from "./mountSessions";

const ENGLISH = new FakeMessageCatalogue({ language: "en-GB" });
const AFRIKAANS = new FakeMessageCatalogue({
  language: "af",
  overrides: {
    "tools.locate.locating": "Soek tans jou plek...",
    "draw.shapeLabel.polygon": "Veelhoek {serial}",
  },
});
const LINE = [
  { lat: 10, lng: 10 },
  { lat: 10, lng: 11 },
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const CENTRE: LatLng = { lat: 48.8566, lng: 2.3522 };
const TRIANGLE: readonly LatLng[] = [
  { lat: 48.85, lng: 2.35 },
  { lat: 48.85, lng: 2.36 },
  { lat: 48.86, lng: 2.35 },
];

/** What the controller and the tap give the drawing, when a test has no map. */
const DRAW: MountDrawInputs = {
  active: () => true,
  getAdapter: () => null,
  linkedShapes: () => undefined,
};

function setup(label?: string, draw: Partial<MountDrawInputs> = {}) {
  const services = createFakeServices();
  const messageStore = createMessageStore(services);
  const sessions = createMountSessions({
    services,
    messageStore,
    label,
    draw: { ...DRAW, ...draw },
  });
  return { services, messageStore, sessions };
}

/** A mounted fake adapter, with its view at {@link CENTRE}. */
async function mountedAdapter(): Promise<MapAdapter> {
  const adapter = new FakeMapAdapter();
  await adapter.mount(new FakeMapHost(), {
    basemap: {
      id: "x",
      name: "X",
      source: { kind: "vector", styleUrl: "https://x.test/style" },
      minZoom: 0,
      maxZoom: 20,
      thumbnail: "",
      attribution: [],
      appearance: "light",
    },
    reducedMotion: true,
    view: { center: CENTRE, zoom: 14, bearing: 0 },
  });
  return adapter;
}

/** Draws the triangle as a finished polygon, and lets what it announces go out. */
async function drawnTriangle(sessions: MountSessions): Promise<void> {
  for (const at of TRIANGLE) {
    sessions.draw.addPoint(at);
  }
  sessions.draw.finish();
  await vi.advanceTimersByTimeAsync(DRAW_ANNOUNCE_DELAY_MS);
}

const polite = (sessions: { live: { getTexts: () => { polite: string } } }) =>
  sessions.live.getTexts().polite;

describe("createMountSessions", () => {
  describe("what is announced", () => {
    it("starts with the map's label", () => {
      const { sessions } = setup("Harbour");

      sessions.announce("Zoomed in");

      expect(polite(sessions)).toBe("Harbour: Zoomed in");
    });

    it("says a map's message as it is when the map has no label", () => {
      const { sessions } = setup();

      sessions.announce("Zoomed in");

      expect(polite(sessions)).toBe("Zoomed in");
    });

    it("also names the map in what a session says", async () => {
      const { sessions } = setup("Harbour");

      sessions.locate.locate();
      await vi.advanceTimersByTimeAsync(0);

      expect(polite(sessions)).toMatch(/^Harbour: Location found/);
    });
  });

  describe("the language", () => {
    function inAfrikaans() {
      const services = createFakeServices({
        messages: ENGLISH,
        languages: createLanguageCatalogue(
          [
            { tag: "en-GB", label: "English" },
            { tag: "af", label: "Afrikaans" },
          ],
          "en-GB",
          () => AFRIKAANS,
        ),
      });
      services.fakes.settings.set({ language: "af" });
      return services;
    }

    async function locating(
      services: ReturnType<typeof createFakeServices>,
      store: MessageStore,
    ) {
      const { locate } = createMountSessions({
        services,
        messageStore: store,
        label: undefined,
        draw: DRAW,
      });
      services.fakes.location.holdNext();
      locate.locate();
      await vi.advanceTimersByTimeAsync(0);
      return locate.getSnapshot().message;
    }

    it("is the one the store has loaded, which the mount keeps the store running for", async () => {
      const services = inAfrikaans();

      expect(await locating(services, createMessageStore(services))).toBe(
        "Soek tans jou plek...",
      );
    });

    it("is the services' own catalogue when the host offers no languages", async () => {
      const services = createFakeServices({ messages: ENGLISH });
      const store: MessageStore = {
        getState: () => ({
          messages: AFRIKAANS,
          failed: null,
          retrying: false,
        }),
        getInitialState: () => ({
          messages: AFRIKAANS,
          failed: null,
          retrying: false,
        }),
        subscribe: () => () => {},
        retry: () => {},
      };

      expect(await locating(services, store)).toBe("Finding your location...");
    });
  });

  describe("the units", () => {
    it("announces a measurement again when the person changes them", async () => {
      const { services, sessions } = setup();
      for (const point of LINE) {
        sessions.measure.addPoint(point);
      }
      await vi.advanceTimersByTimeAsync(MEASURE_ANNOUNCE_DELAY_MS);
      expect(polite(sessions)).toMatch(/kilometres/);

      services.fakes.settings.set({ units: "imperial" });
      await vi.advanceTimersByTimeAsync(MEASURE_ANNOUNCE_DELAY_MS + 1000);

      expect(polite(sessions)).toMatch(/miles/);
    });

    it("words a location in the units shown when the fix arrives", async () => {
      const { services, sessions } = setup();
      const held = services.fakes.location.holdNext();
      sessions.locate.locate();
      services.fakes.settings.set({ units: "imperial" });
      held.resolve(DEFAULT_FAKE_FIX);
      await vi.advanceTimersByTimeAsync(0);

      expect(polite(sessions)).toMatch(/feet/);
    });
  });

  describe("the ports", () => {
    it("asks the services' routing provider for a route", async () => {
      const { services, sessions } = setup();
      sessions.directions.addStop({ lat: 10, lng: 10 });
      sessions.directions.addStop({ lat: 11, lng: 11 });

      sessions.directions.requestRoute();
      await vi.advanceTimersByTimeAsync(0);

      expect(services.fakes.routing.routeCalls).toHaveLength(1);
      expect(sessions.directions.getSnapshot().state.status).toBe("done");
    });

    it("leaves a location error to the banner, which reports it", async () => {
      const { services, sessions } = setup();
      services.fakes.location.failWith("denied");

      sessions.locate.locate();
      await vi.advanceTimersByTimeAsync(0);

      expect(sessions.locate.getSnapshot().state).toBe("error");
      expect(sessions.live.getTexts()).toEqual({ polite: "", assertive: "" });
    });
  });

  describe("the drawing", () => {
    it("starts what it announces with the map's label, once it is started", async () => {
      const { sessions } = setup("Harbour");
      sessions.draw.start();

      await drawnTriangle(sessions);

      expect(polite(sessions)).toMatch(/^Harbour: /);
    });

    it("words an announcement in the units shown", async () => {
      const { services, sessions } = setup();
      sessions.draw.start();
      services.fakes.settings.set({ units: "imperial" });

      await drawnTriangle(sessions);

      expect(polite(sessions)).toMatch(/acres|feet|miles/);
    });

    it("works only while the controller says the tool is open", () => {
      let open = false;
      const { sessions } = setup(undefined, { active: () => open });

      sessions.draw.onMapClick({ latlng: CENTRE, point: { x: 0, y: 0 } });
      expect(sessions.draw.getSnapshot().state.shapes).toHaveLength(0);

      open = true;
      sessions.draw.onMapClick({ latlng: CENTRE, point: { x: 0, y: 0 } });
      expect(sessions.draw.getSnapshot().state.shapes).toHaveLength(1);
    });

    it("places a point at the centre of the map that is drawing", async () => {
      const adapter = await mountedAdapter();
      const { sessions } = setup(undefined, { getAdapter: () => adapter });
      sessions.draw.setMode("point");

      sessions.draw.placeAtCentre();

      expect(sessions.draw.getSnapshot().state.shapes[0]?.vertices).toEqual([
        CENTRE,
      ]);
    });

    const linkedTriangle = () =>
      encodeShapes([
        {
          id: "a",
          kind: "polygon",
          label: "Linked",
          done: true,
          vertices: [...TRIANGLE],
        },
      ]) ?? undefined;

    it("loads the shapes a link carries, read once when it is made", () => {
      const linkedShapes = vi.fn(linkedTriangle);

      const { sessions } = setup(undefined, { linkedShapes });

      expect(sessions.draw.getSnapshot().state.shapes[0]?.vertices).toEqual(
        TRIANGLE,
      );
      expect(linkedShapes).toHaveBeenCalledTimes(1);
    });

    it("says nothing of a drawing loaded from a link until it is started, and then says it once", async () => {
      const { sessions } = setup(undefined, { linkedShapes: linkedTriangle });
      const heard: string[] = [];
      sessions.live.subscribe(() => heard.push(polite(sessions)));

      await vi.advanceTimersByTimeAsync(DRAW_ANNOUNCE_DELAY_MS * 2);
      expect(heard).toEqual([]);
      expect(sessions.live.getTexts()).toEqual({ polite: "", assertive: "" });

      sessions.draw.start();
      await vi.advanceTimersByTimeAsync(DRAW_ANNOUNCE_DELAY_MS * 2);

      expect(heard).toHaveLength(1);
      expect(heard[0]).not.toBe("");
    });

    it("says nothing of a change made before it is started, and says the last one when it is", async () => {
      const { sessions } = setup();
      const heard: string[] = [];
      sessions.live.subscribe(() => heard.push(polite(sessions)));

      sessions.draw.addPoint(TRIANGLE[0] as LatLng);
      await vi.advanceTimersByTimeAsync(DRAW_ANNOUNCE_DELAY_MS * 2);
      expect(heard).toEqual([]);

      sessions.draw.start();
      await vi.advanceTimersByTimeAsync(DRAW_ANNOUNCE_DELAY_MS * 2);

      expect(heard).toHaveLength(1);
    });

    it("puts the vertex of a tap on a midpoint on the great circle when the setting is a globe", () => {
      const { services, sessions } = setup();
      services.fakes.settings.set({ projection: "globe" });
      sessions.draw.setMode("line");
      sessions.draw.addPoint({ lat: 51.5, lng: -0.1 });
      sessions.draw.addPoint({ lat: 40.7, lng: -74 });
      sessions.draw.finish();
      const id = sessions.draw.getSnapshot().state.shapes[0]?.id ?? "";

      for (const phase of ["start", "end"] as const) {
        sessions.draw.onHandleDrag({
          id: `${id}:m:1`,
          phase,
          latlng: { lat: 0, lng: 0 },
          moved: false,
        });
      }

      // London to New York bows north to 52.36 N, not the 46.1 N average.
      expect(
        sessions.draw.getSnapshot().state.shapes[0]?.vertices[1]?.lat,
      ).toBeCloseTo(52.36, 1);
    });

    it("names a new shape in the language the store has loaded", () => {
      const services = createFakeServices({
        messages: ENGLISH,
        languages: createLanguageCatalogue(
          [
            { tag: "en-GB", label: "English" },
            { tag: "af", label: "Afrikaans" },
          ],
          "en-GB",
          () => AFRIKAANS,
        ),
      });
      services.fakes.settings.set({ language: "af" });
      const { draw } = createMountSessions({
        services,
        messageStore: createMessageStore(services),
        label: undefined,
        draw: DRAW,
      });
      draw.setMode("polygon");

      draw.addPoint(CENTRE);

      expect(draw.getSnapshot().state.shapes[0]?.label).toBe("Veelhoek 1");
    });

    describe("the ports", () => {
      it("saves an export through the services' file saver", async () => {
        const { services, sessions } = setup();
        await drawnTriangle(sessions);

        await sessions.draw.exportGeoJson();

        expect(services.fakes.fileSaver.saved[0]?.filename).toBe(
          "mapcairn-shapes.geojson",
        );
      });

      it("copies a link through the services' clipboard, from the services' address", async () => {
        const { services, sessions } = setup();
        services.fakes.url.write({ basemapId: "positron" });
        await drawnTriangle(sessions);

        await sessions.draw.copyLink();

        expect(services.fakes.clipboard.written[0]).toContain(
          "#basemap=positron&shapes=",
        );
      });

      it("asks for a file through the services' file opener", async () => {
        const { services, sessions } = setup();

        const imported = sessions.draw.importFile();

        expect(services.fakes.fileOpener.waiting).toBe(true);
        services.fakes.fileOpener.cancel();
        await imported;
      });
    });
  });

  describe("dispose", () => {
    it("aborts a location request that is running", async () => {
      const { services, sessions } = setup();
      services.fakes.location.holdNext();
      sessions.locate.locate();
      await vi.advanceTimersByTimeAsync(0);
      const signal = services.fakes.location.locateCalls[0]?.signal;

      sessions.dispose();

      expect(signal?.aborted).toBe(true);
    });

    it("aborts a route request that is running", async () => {
      const { services, sessions } = setup();
      services.fakes.routing.holdNextRoute();
      sessions.directions.addStop({ lat: 10, lng: 10 });
      sessions.directions.addStop({ lat: 11, lng: 11 });
      sessions.directions.requestRoute();
      await vi.advanceTimersByTimeAsync(0);
      const signal = services.fakes.routing.routeCalls[0]?.signal;

      sessions.dispose();

      expect(signal?.aborted).toBe(true);
    });

    it("stops a measurement that is waiting to be announced", async () => {
      const { sessions } = setup();
      for (const point of LINE) {
        sessions.measure.addPoint(point);
      }

      sessions.dispose();
      await vi.advanceTimersByTimeAsync(MEASURE_ANNOUNCE_DELAY_MS * 2);

      expect(polite(sessions)).toBe("");
    });

    it("drops what the announcer still has waiting", async () => {
      const { sessions } = setup();
      sessions.announce("First");
      sessions.announce("Second");

      sessions.dispose();
      await vi.advanceTimersByTimeAsync(THROTTLE_MS * 2);

      expect(polite(sessions)).toBe("First");
    });

    it("stops following the settings", () => {
      const { services, sessions } = setup();
      const setUnits = vi.spyOn(sessions.measure, "setUnits");

      sessions.dispose();
      services.fakes.settings.set({ units: "imperial" });

      expect(setUnits).not.toHaveBeenCalled();
    });

    it("lets go of the message store it started", () => {
      const services = createFakeServices();
      const messageStore = createMessageStore(services);
      const stop = vi.fn();
      vi.spyOn(messageStore, "subscribe").mockReturnValue(stop);
      const { dispose } = createMountSessions({
        services,
        messageStore,
        label: undefined,
        draw: DRAW,
      });
      expect(stop).not.toHaveBeenCalled();

      dispose();

      expect(stop).toHaveBeenCalledTimes(1);
    });
  });
});
