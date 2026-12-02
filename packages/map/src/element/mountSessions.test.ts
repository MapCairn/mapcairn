// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  createMessageStore,
  DEFAULT_FAKE_FIX,
  FakeMessageCatalogue,
  type MessageStore,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEASURE_ANNOUNCE_DELAY_MS } from "../tools/MeasureToolbar/measureSession";
import { THROTTLE_MS } from "../ui/LiveRegion/announcer";
import { createMountSessions } from "./mountSessions";

const ENGLISH = new FakeMessageCatalogue({ language: "en-GB" });
const AFRIKAANS = new FakeMessageCatalogue({
  language: "af",
  overrides: { "tools.locate.locating": "Soek tans jou plek..." },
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

function setup(label?: string) {
  const services = createFakeServices();
  const messageStore = createMessageStore(services);
  const sessions = createMountSessions({ services, messageStore, label });
  return { services, messageStore, sessions };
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
      });
      expect(stop).not.toHaveBeenCalled();

      dispose();

      expect(stop).toHaveBeenCalledTimes(1);
    });
  });
});
