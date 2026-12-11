// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  createFakeServices,
  formatMessage,
  PortAbortError,
  SearchError,
  type SearchErrorKind,
  type SearchResult,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  createSearchSession,
  MIN_SEARCH_LENGTH,
  type SearchSessionInputs,
} from "./searchSession";

const CAPE_TOWN: SearchResult = {
  id: "ct",
  label: "Cape Town",
  centre: { lat: -33.9249, lng: 18.4241 },
};
const CAPRICORN: SearchResult = {
  id: "cp",
  label: "Capricorn",
  centre: { lat: -23.9, lng: 29.4 },
};
const COORDINATES = "-26.2041, 28.0473";

interface Spoken {
  readonly text: string;
  readonly priority: string | undefined;
}

type PickHandler = (result: SearchResult) => boolean;

interface SetupOptions extends Partial<Omit<SearchSessionInputs, "onPick">> {
  /** The host's pick handler, handed over as the session reads it. */
  readonly onPick?: PickHandler;
  /** The session's own `onPick` input, to change the handler between searches. */
  readonly pickGetter?: SearchSessionInputs["onPick"];
}

function setup(
  { onPick, pickGetter, ...inputs }: SetupOptions = {},
  services = createFakeServices(),
) {
  const spoken: Spoken[] = [];
  const announce: Announce = (said, options) => {
    spoken.push({
      text:
        typeof said === "string"
          ? said
          : formatMessage(services.messages, said),
      priority: options?.priority,
    });
  };
  const session = createSearchSession({
    provider: () => services.search,
    announce: () => announce,
    messages: () => services.messages,
    getBias: () => undefined,
    onPick: pickGetter ?? (() => onPick),
    ...inputs,
  });
  return { session, services, spoken };
}

/** Lets a settled provider promise reach the session. */
async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

async function searchFor(
  session: ReturnType<typeof setup>["session"],
  text: string,
) {
  session.setQuery(text);
  session.submit();
  await flush();
}

describe("createSearchSession", () => {
  it("starts idle with an empty query and asks the provider for nothing", async () => {
    const { session, services } = setup();
    await flush();
    expect(session.getSnapshot()).toEqual({
      query: "",
      state: { status: "idle" },
    });
    expect(services.fakes.search.searchCalls).toHaveLength(0);
  });

  it("reads the provider and the catalogue it is handed afresh for each search", async () => {
    const first = createFakeServices();
    const second = createFakeServices();
    let current = first;
    const { session } = setup({
      provider: () => current.search,
      messages: () => current.messages,
    });
    await searchFor(session, "cape");
    await searchFor(session, COORDINATES);
    current = second;
    await searchFor(session, "cairo");
    await searchFor(session, "51.5, -0.12");
    expect(first.fakes.search.searchCalls.map((c) => c.query)).toEqual([
      "cape",
    ]);
    expect(second.fakes.search.searchCalls.map((c) => c.query)).toEqual([
      "cairo",
    ]);
    const keys = (services: typeof first) =>
      services.fakes.messages.calls.map((call) => call.key);
    expect(keys(first)).toContain("search.coordinatesLabel");
    expect(keys(second)).toContain("search.coordinatesLabel");
  });

  it("exports the shortest searchable length", () => {
    expect(MIN_SEARCH_LENGTH).toBe(2);
  });

  it("only stores typed text: never searches, replaces the snapshot and tells listeners", async () => {
    const { session, services } = setup();
    const listener = vi.fn();
    session.subscribe(listener);
    const before = session.getSnapshot();
    session.setQuery("cape");
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot()).not.toBe(before);
    expect(session.getSnapshot().query).toBe("cape");
    expect(services.fakes.search.searchCalls).toHaveLength(0);
  });

  it("stops telling a listener that unsubscribed", () => {
    const { session } = setup();
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    stop();
    session.setQuery("cape");
    expect(listener).not.toHaveBeenCalled();
  });

  it("searches for the trimmed text, hands over the bias read at that moment and a signal", async () => {
    const first: Bounds = { south: -34, west: 18, north: -33, east: 19 };
    const second: Bounds = { south: -35, west: 17, north: -32, east: 20 };
    let bias = first;
    const { session, services } = setup({ getBias: () => bias });
    bias = second;
    await searchFor(session, "  cape  ");
    const [call] = services.fakes.search.searchCalls;
    expect(call?.query).toBe("cape");
    expect(call?.options?.bias).toBe(second);
    expect(call?.options?.signal).toBeInstanceOf(AbortSignal);
  });

  it("goes through loading, then shows the results", async () => {
    const { session, services } = setup();
    const held = services.fakes.search.holdNext();
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({ status: "loading" });
    held.resolve([CAPE_TOWN]);
    await flush();
    expect(session.getSnapshot().state).toEqual({
      status: "results",
      results: [CAPE_TOWN],
    });
  });

  it.each(["", " ", "c", " c ", "   "])(
    "does not search for %j, which is under the minimum once trimmed",
    async (text) => {
      const { session, services } = setup();
      await searchFor(session, text);
      session.retry();
      await flush();
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(session.getSnapshot().state).toEqual({ status: "idle" });
    },
  );

  it.each([
    [
      "loading",
      (search: ReturnType<typeof createFakeServices>["fakes"]["search"]) =>
        search.holdNext(),
    ],
    [
      "results",
      (search: ReturnType<typeof createFakeServices>["fakes"]["search"]) =>
        search.setDefaultResults([CAPE_TOWN]),
    ],
    ["empty", () => undefined],
  ] as const)(
    "does not search again for the same text while it is %s",
    async (status, prepare) => {
      const { session, services } = setup();
      prepare(services.fakes.search);
      await searchFor(session, "cape");
      expect(session.getSnapshot().state.status).toBe(status);
      session.submit();
      await flush();
      expect(services.fakes.search.searchCalls).toHaveLength(1);
    },
  );

  it("searches again for the same text after a failure", async () => {
    const { session, services } = setup();
    services.fakes.search.failWith("invalid");
    await searchFor(session, "cape");
    services.fakes.search.clearFailure();
    session.submit();
    await flush();
    expect(services.fakes.search.searchCalls).toHaveLength(2);
  });

  it("returns to idle and aborts the request when the text changes, and drops its late answer", async () => {
    const { session, services, spoken } = setup();
    const held = services.fakes.search.holdNext();
    await searchFor(session, "cape");
    const signal = services.fakes.search.searchCalls[0]?.options?.signal;
    session.setQuery("cape t");
    expect(signal?.aborted).toBe(true);
    expect(session.getSnapshot().state).toEqual({ status: "idle" });
    held.resolve([CAPE_TOWN]);
    await flush();
    expect(session.getSnapshot().state).toEqual({ status: "idle" });
    expect(spoken).toEqual([]);
  });

  it("hides results for older text as soon as the text changes", async () => {
    const { session, services } = setup();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    await searchFor(session, "cape");
    session.setQuery("capr");
    expect(session.getSnapshot().state).toEqual({ status: "idle" });
  });

  it("keeps only the latest search when a stale answer arrives late", async () => {
    const { session, services, spoken } = setup();
    const first = services.fakes.search.holdNext();
    const second = services.fakes.search.holdNext();
    await searchFor(session, "ca");
    session.retry();
    await flush();
    const [firstCall, secondCall] = services.fakes.search.searchCalls;
    expect(firstCall?.options?.signal?.aborted).toBe(true);
    expect(secondCall?.options?.signal?.aborted).toBe(false);
    second.resolve([CAPRICORN]);
    await flush();
    first.resolve([CAPE_TOWN]);
    await flush();
    expect(session.getSnapshot().state).toEqual({
      status: "results",
      results: [CAPRICORN],
    });
    expect(spoken).toEqual([{ text: "1 result", priority: "polite" }]);
  });

  it("ignores an aborted request that fails afterwards", async () => {
    const { session, services, spoken } = setup();
    const first = services.fakes.search.holdNext();
    services.fakes.search.holdNext();
    await searchFor(session, "ca");
    session.retry();
    first.reject(new Error("late"));
    await flush();
    expect(session.getSnapshot().state).toEqual({ status: "loading" });
    expect(spoken).toEqual([]);
  });

  it("ignores a PortAbortError that did not come from its own signal", async () => {
    const services = createFakeServices({
      search: {
        search: () => Promise.reject(new PortAbortError()),
        reverse: () => Promise.resolve(null),
      },
    });
    const { session, spoken } = setup({}, services);
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({ status: "loading" });
    expect(spoken).toEqual([]);
  });

  it("drops results that arrive after clear from a provider that ignores its signal", async () => {
    let deliver: (results: SearchResult[]) => void = () => undefined;
    const services = createFakeServices({
      search: {
        search: () =>
          new Promise((resolve) => {
            deliver = resolve;
          }),
        reverse: () => Promise.resolve(null),
      },
    });
    const { session, spoken } = setup({}, services);
    await searchFor(session, "cape");
    session.clear();
    deliver([CAPE_TOWN]);
    await flush();
    expect(session.getSnapshot()).toEqual({
      query: "",
      state: { status: "idle" },
    });
    expect(spoken).toEqual([]);
  });

  it("announces the count politely, and no results politely", async () => {
    const { session, services, spoken } = setup();
    services.fakes.search.setResults("cape", [CAPE_TOWN, CAPRICORN]);
    await searchFor(session, "cape");
    await searchFor(session, "zzzz");
    expect(spoken).toEqual([
      { text: "2 results", priority: "polite" },
      { text: "No results", priority: "polite" },
    ]);
    expect(session.getSnapshot().state).toEqual({ status: "empty" });
  });

  it("does not announce while loading", async () => {
    const { session, services, spoken } = setup();
    services.fakes.search.holdNext();
    await searchFor(session, "cape");
    expect(spoken).toEqual([]);
  });

  it.each([
    ["network", "Search service not reachable. Check your connection."],
    ["unauthorised", "Access to search was refused."],
    ["rate-limited", "Too many searches. Wait a moment."],
    ["server", "Search had a problem. Try later."],
    ["invalid", "Search failed. Try again."],
  ] as const)(
    "maps a %s failure to an error state and an assertive announcement",
    async (kind, text) => {
      const { session, services, spoken } = setup();
      services.fakes.search.failWith(kind);
      await searchFor(session, "cape");
      expect(session.getSnapshot().state).toEqual({ status: "error", kind });
      expect(spoken).toEqual([{ text, priority: "assertive" }]);
    },
  );

  it("says offline only when no answer came and the device says it is offline", async () => {
    const { session, services, spoken } = setup({ isOffline: () => true });
    services.fakes.search.failWith("network");
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({
      status: "error",
      kind: "offline",
    });
    expect(spoken).toEqual([
      {
        text: "You seem to be offline. Check your connection.",
        priority: "assertive",
      },
    ]);
  });

  it("says what the service said, not offline, when an answer came while the device says it is offline", async () => {
    const { session, services } = setup({ isOffline: () => true });
    services.fakes.search.failWith("server");
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({
      status: "error",
      kind: "server",
    });
  });

  it("treats an unexpected error as no answer", async () => {
    const services = createFakeServices({
      search: {
        search: () => Promise.reject(new Error("boom")),
        reverse: () => Promise.resolve(null),
      },
    });
    const { session } = setup({}, services);
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({
      status: "error",
      kind: "network",
    });
  });

  it("shows a kind added in a later release as invalid", async () => {
    const later = new SearchError("from-a-later-release" as SearchErrorKind);
    const services = createFakeServices({
      search: {
        search: () => Promise.reject(later),
        reverse: () => Promise.resolve(null),
      },
    });
    const { session } = setup({}, services);
    await searchFor(session, "cape");
    expect(session.getSnapshot().state).toEqual({
      status: "error",
      kind: "invalid",
    });
  });

  it("does not say the same outcome twice in a row, until the box is emptied or Retry is pressed", async () => {
    const { session, services, spoken } = setup();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    await searchFor(session, "ca");
    await searchFor(session, "cap");
    expect(spoken).toHaveLength(1);
    session.clear();
    await searchFor(session, "ca");
    expect(spoken).toHaveLength(2);
    session.setQuery("c");
    await searchFor(session, "ca");
    expect(spoken).toHaveLength(3);
    session.retry();
    await flush();
    expect(spoken).toHaveLength(4);
  });

  it("keeps the last outcome when only longer text is typed", async () => {
    const { session, services, spoken } = setup();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    await searchFor(session, "ca");
    session.setQuery("cap");
    session.submit();
    await flush();
    expect(spoken).toHaveLength(1);
  });

  it("settle puts text in the box without searching, cancels a request and lets the next outcome be said", async () => {
    const { session, services, spoken } = setup();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    await searchFor(session, "cape");
    session.settle("Cape Town");
    expect(session.getSnapshot()).toEqual({
      query: "Cape Town",
      state: { status: "idle" },
    });
    expect(services.fakes.search.searchCalls).toHaveLength(1);
    session.submit();
    await flush();
    expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
      "cape",
      "Cape Town",
    ]);
    expect(spoken).toHaveLength(2);
  });

  it("settle cancels a search in flight", async () => {
    const { session, services } = setup();
    services.fakes.search.holdNext();
    await searchFor(session, "cape");
    const signal = services.fakes.search.searchCalls[0]?.options?.signal;
    session.settle("Cape Town");
    expect(signal?.aborted).toBe(true);
  });

  it("clear empties the box", async () => {
    const { session, services } = setup();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    await searchFor(session, "cape");
    session.clear();
    expect(session.getSnapshot()).toEqual({
      query: "",
      state: { status: "idle" },
    });
  });

  it("retry searches again at once for the trimmed text and cancels the request before it", async () => {
    const { session, services } = setup();
    services.fakes.search.failWith("invalid");
    await searchFor(session, " cape ");
    services.fakes.search.clearFailure();
    services.fakes.search.setResults("cape", [CAPE_TOWN]);
    session.retry();
    await flush();
    expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
      "cape",
      "cape",
    ]);
    expect(session.getSnapshot().state).toEqual({
      status: "results",
      results: [CAPE_TOWN],
    });
  });

  it("dispose aborts a request in flight and the late answer changes nothing", async () => {
    const { session, services, spoken } = setup();
    const held = services.fakes.search.holdNext();
    await searchFor(session, "cape");
    const signal = services.fakes.search.searchCalls[0]?.options?.signal;
    session.dispose();
    expect(signal?.aborted).toBe(true);
    held.resolve([CAPE_TOWN]);
    await flush();
    expect(session.getSnapshot().state).toEqual({ status: "loading" });
    expect(spoken).toEqual([]);
  });

  describe("with a host that takes the only result", () => {
    it("picks one result: hands it over, shows its label in the box, goes idle and says where the map went", async () => {
      const onPick = vi.fn(() => true);
      const { session, services, spoken } = setup({ onPick });
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      await searchFor(session, "cape");
      expect(onPick).toHaveBeenCalledExactlyOnceWith(CAPE_TOWN);
      expect(session.getSnapshot()).toEqual({
        query: "Cape Town",
        state: { status: "idle" },
      });
      expect(spoken).toEqual([
        { text: "Showing Cape Town on the map.", priority: "polite" },
      ]);
    });

    it("says a repeated pick again", async () => {
      const { session, services, spoken } = setup({ onPick: () => true });
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      await searchFor(session, "cape");
      await searchFor(session, "cape");
      expect(spoken).toHaveLength(2);
    });

    it("lets the same list be said again after a pick in between", async () => {
      const { session, services, spoken } = setup({
        onPick: () => true,
      });
      services.fakes.search.setResults("ab", [CAPE_TOWN, CAPRICORN]);
      services.fakes.search.setResults("cd", [CAPE_TOWN]);
      await searchFor(session, "ab");
      await searchFor(session, "cd");
      await searchFor(session, "ab");
      expect(spoken.map((s) => s.text)).toEqual([
        "2 results",
        "Showing Cape Town on the map.",
        "2 results",
      ]);
    });

    it("leaves several results as a list", async () => {
      const onPick = vi.fn(() => true);
      const { session, services, spoken } = setup({ onPick });
      services.fakes.search.setResults("cape", [CAPE_TOWN, CAPRICORN]);
      await searchFor(session, "cape");
      expect(onPick).not.toHaveBeenCalled();
      expect(spoken).toEqual([{ text: "2 results", priority: "polite" }]);
    });

    it("leaves no results as no results", async () => {
      const onPick = vi.fn(() => true);
      const { session } = setup({ onPick });
      await searchFor(session, "zzzz");
      expect(onPick).not.toHaveBeenCalled();
      expect(session.getSnapshot().state).toEqual({ status: "empty" });
    });

    it("shows a list of one, with the count, when the host declines", async () => {
      const onPick = vi.fn(() => false);
      const { session, services, spoken } = setup({ onPick });
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      await searchFor(session, "cape");
      expect(onPick).toHaveBeenCalledWith(CAPE_TOWN);
      expect(session.getSnapshot()).toEqual({
        query: "cape",
        state: { status: "results", results: [CAPE_TOWN] },
      });
      expect(spoken).toEqual([{ text: "1 result", priority: "polite" }]);
    });

    it("shows one result as a list when the host takes none", async () => {
      const { session, services } = setup();
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      await searchFor(session, "cape");
      expect(session.getSnapshot().state).toEqual({
        status: "results",
        results: [CAPE_TOWN],
      });
    });

    it("picks a coordinate pair and names the place, without the provider", async () => {
      const onPick = vi.fn(() => true);
      const { session, services, spoken } = setup({ onPick });
      await searchFor(session, COORDINATES);
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(onPick).toHaveBeenCalledTimes(1);
      expect(spoken).toEqual([
        {
          text: "Showing Coordinates 26.20410° S, 28.04730° E on the map.",
          priority: "polite",
        },
      ]);
    });

    it("does not pick for text that changed while the search was running", async () => {
      const onPick = vi.fn(() => true);
      const { session, services } = setup({ onPick });
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      session.setQuery("cape");
      session.submit();
      session.setQuery("cairo");
      await flush();
      expect(onPick).not.toHaveBeenCalled();
      expect(session.getSnapshot().query).toBe("cairo");
    });

    it("reads the host's latest pick handler each time", async () => {
      let current: PickHandler = () => false;
      const { session, services } = setup({ pickGetter: () => current });
      services.fakes.search.setResults("cape", [CAPE_TOWN]);
      await searchFor(session, "cape");
      expect(session.getSnapshot().state.status).toBe("results");
      session.clear();
      current = () => true;
      await searchFor(session, "cape");
      expect(session.getSnapshot().state.status).toBe("idle");
    });
  });

  describe("coordinates", () => {
    it("answers a coordinate pair with one result, never goes through loading and sends no request", () => {
      const { session, services, spoken } = setup();
      session.setQuery(COORDINATES);
      session.submit();
      const state = session.getSnapshot().state;
      expect(state.status).toBe("results");
      if (state.status === "results") {
        expect(state.results).toHaveLength(1);
        expect(state.results[0]?.centre.lat).toBeCloseTo(-26.2041, 4);
      }
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(spoken).toEqual([
        {
          text: "1 result, Coordinates 26.20410° S, 28.04730° E",
          priority: "polite",
        },
      ]);
    });

    it("cancels a search in flight when coordinates are submitted instead", async () => {
      const { session, services } = setup();
      services.fakes.search.holdNext();
      await searchFor(session, "cape");
      const signal = services.fakes.search.searchCalls[0]?.options?.signal;
      await searchFor(session, COORDINATES);
      expect(signal?.aborted).toBe(true);
      expect(session.getSnapshot().state.status).toBe("results");
    });

    it("words the label with the catalogue it is handed each time", () => {
      const services = createFakeServices();
      const { session } = setup(
        { messages: () => services.messages },
        services,
      );
      session.setQuery(COORDINATES);
      session.submit();
      expect(services.fakes.messages.calls).toContainEqual({
        key: "search.coordinatesLabel",
        params: { latitude: "26.20410° S", longitude: "28.04730° E" },
      });
    });

    it("answers again on retry", () => {
      const { session, services } = setup();
      session.setQuery(COORDINATES);
      session.submit();
      session.retry();
      expect(session.getSnapshot().state.status).toBe("results");
      expect(services.fakes.search.searchCalls).toHaveLength(0);
    });

    it.each(["1 Dec 2015", "12 Rue 10", "02-123", "E1 6"])(
      "sends %j to the geocoder, because it is not a coordinate pair",
      async (text) => {
        const { session, services } = setup();
        services.fakes.search.setDefaultResults([CAPE_TOWN]);
        await searchFor(session, text);
        expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
          text,
        ]);
      },
    );
  });
});
