// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  PortAbortError,
  type SearchResult,
} from "@mapcairn/core";
import { act, renderHook } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../services/ServicesProvider";
import {
  MIN_SUGGEST_LENGTH,
  SUGGEST_COOLDOWN_MS,
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_FAILURE_LIMIT,
} from "./suggestionsSession";
import { useSuggestions } from "./useSuggestions";

const announce = vi.hoisted(() => vi.fn());
const messages = vi.hoisted(() => [] as unknown[]);

vi.mock("../../ui/LiveRegion", async () => {
  const { englishAnnounce } = await import(
    "../../ui/LiveRegion/englishAnnounce"
  );
  const speak = englishAnnounce(announce, (message) => messages.push(message));
  return { useAnnounce: () => speak };
});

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

const UNAVAILABLE = [
  "Suggestions are unavailable. Press Enter to search.",
  { priority: "polite" },
];

interface Props {
  readonly query: string;
  readonly enabled?: boolean;
}

function setup(
  initial: Props,
  services: ReturnType<typeof createFakeServices> = createFakeServices(),
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  );
  const view = renderHook(
    ({ query, enabled = true }: Props) => useSuggestions(query, enabled),
    { wrapper, initialProps: initial },
  );
  return { ...view, services, fake: services.fakes.suggestions };
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("useSuggestions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    announce.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks nothing until the text has settled, then asks once", async () => {
    const { rerender, fake } = setup({ query: "" });
    rerender({ query: "cap" });
    await advance(SUGGEST_DEBOUNCE_MS - 1);
    rerender({ query: "cape" });
    await advance(SUGGEST_DEBOUNCE_MS - 1);
    expect(fake.suggestCalls).toHaveLength(0);
    await advance(1);
    expect(fake.suggestCalls.map((call) => call.query)).toEqual(["cape"]);
  });

  it("returns the suggestions and announces how many, politely", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    const { result } = setup({ query: "cap" }, services);
    expect(result.current).toEqual([]);
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(result.current).toEqual([CAPE_TOWN, CAPRICORN]);
    expect(announce).toHaveBeenCalledWith("2 suggestions", {
      priority: "polite",
    });
  });

  it("hands the announcer the count as a key and parameters", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    setup({ query: "cap" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(messages).toContainEqual({
      key: "announce.suggestions",
      params: { count: 2 },
    });
  });

  it("announces when nothing matches", async () => {
    const { result } = setup({ query: "zzz" });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(result.current).toEqual([]);
    expect(announce).toHaveBeenCalledWith("No suggestions", {
      priority: "polite",
    });
  });

  it(`asks nothing for fewer than ${MIN_SUGGEST_LENGTH} characters, and ignores spaces`, async () => {
    const { rerender, fake } = setup({ query: "ca" });
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    rerender({ query: "  ca  " });
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(0);
  });

  it("trims the text it asks about", async () => {
    const { fake } = setup({ query: "  cape  " });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(fake.suggestCalls.map((call) => call.query)).toEqual(["cape"]);
  });

  it("asks nothing for a pair of coordinates", async () => {
    const { result, fake } = setup({ query: "-26.2041, 28.0473" });
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(0);
    expect(result.current).toEqual([]);
  });

  it.each([
    "-26.2041",
    "-26.2041,",
    "-26.2041, 28",
    "-26.2041, 28.",
    "26°12'14.8\"S",
    "26°12'14.8\"S, 28°2'50.3\"E",
    "123",
  ])(
    "asks nothing for %s, which may be a coordinate pair being typed",
    async (query) => {
      const { fake } = setup({ query });
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(0);
    },
  );

  it.each([
    "11SPA7234911844",
    "11spa7234911844",
    "11S PA 72349 11844",
    "11SPA72349",
    "11SPA",
    "31U CT 12345 67890",
    "31U CT 123",
    "33U XP 0544",
    "31U 500000 5500000",
    "31N 500000 4200000",
    "34h261882 6243182",
    "26.2041 south, 28.0473 east",
    "26.2041 south, 28.04",
    "26 degrees 12",
    "coordinates 26.2041, 28.0",
    "-26.2041 North, 28",
  ])(
    "asks nothing for %s, a coordinate reference or one being typed",
    async (query) => {
      const { result, fake } = setup({ query });
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(0);
      expect(result.current).toEqual([]);
    },
  );

  it.each(["5 North", "66 North", "31U ct 12345 67890"])(
    "asks nothing for %s, text of coordinate words and figures",
    async (query) => {
      const { fake } = setup({ query });
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(0);
    },
  );

  it("still asks about Route 66 North, which has a place word", async () => {
    const { fake } = setup({ query: "Route 66 North" });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(fake.suggestCalls).toHaveLength(1);
  });

  it.each([
    "12 Main St",
    "N1 Highway",
    "Café",
    "Paris",
    "12 Rue de Rivoli",
    "Mount 4",
    "12 rue",
    "5 Pub",
    "1 Dec 2015",
  ])("asks about %s, which has a word in it", async (query) => {
    const { fake } = setup({ query });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(fake.suggestCalls).toHaveLength(1);
  });

  it("does not ask again, or abort the request in flight, when only the spaces around the text change", async () => {
    const { rerender, fake } = setup({ query: "cape" });
    await advance(SUGGEST_DEBOUNCE_MS);
    rerender({ query: "cape " });
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(1);
  });

  it("drops an answer that arrives after the text changed, even from a service that ignores its signal", async () => {
    const answers: Array<(results: readonly SearchResult[]) => void> = [];
    const services = createFakeServices({
      suggestions: {
        suggest: () =>
          new Promise<readonly SearchResult[]>((resolve) => {
            answers.push(resolve);
          }),
      },
    });
    const { result, rerender } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    rerender({ query: "capri" });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(answers).toHaveLength(2);
    await act(async () => {
      answers[1]?.([CAPRICORN]);
      answers[0]?.([CAPE_TOWN]);
    });
    expect(result.current).toEqual([CAPRICORN]);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("1 suggestion", {
      priority: "polite",
    });
  });

  it("clears the suggestions it showed when a later request fails", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    const { result, rerender, fake } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(result.current).toEqual([CAPE_TOWN]);
    fake.failWith("failed");
    rerender({ query: "cape t" });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(result.current).toEqual([]);
  });

  it("does not count an abort it did not cause as a failure", async () => {
    const services = createFakeServices({
      suggestions: {
        suggest: () => Promise.reject(new PortAbortError()),
      },
    });
    const { rerender } = setup({ query: "cape" }, services);
    for (const query of ["capet", "capeto", "capetow", "capetown"]) {
      await advance(SUGGEST_DEBOUNCE_MS);
      rerender({ query });
    }
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(announce).not.toHaveBeenCalled();
  });

  it("asks nothing while it is disabled, and clears what it had", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    const { result, rerender, fake } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(result.current).toEqual([CAPE_TOWN]);
    rerender({ query: "cape", enabled: false });
    expect(result.current).toEqual([]);
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(1);
  });

  it("clears the suggestions when the text becomes too short", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    const { result, rerender } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    rerender({ query: "ca" });
    expect(result.current).toEqual([]);
  });

  it("cancels the request in flight when the text changes, and drops its answer", async () => {
    const services = createFakeServices();
    const held = services.fakes.suggestions.holdNext();
    const { result, rerender, fake } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    const signal = fake.suggestCalls[0]?.options?.signal;
    expect(signal?.aborted).toBe(false);
    rerender({ query: "cape t" });
    expect(signal?.aborted).toBe(true);
    held.resolve([CAPRICORN]);
    await advance(0);
    expect(result.current).toEqual([]);
  });

  it("ignores an older answer that arrives after a newer one", async () => {
    const services = createFakeServices();
    const older = services.fakes.suggestions.holdNext();
    const newer = services.fakes.suggestions.holdNext();
    const { result, rerender } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    rerender({ query: "cape t" });
    await advance(SUGGEST_DEBOUNCE_MS);
    newer.resolve([CAPE_TOWN]);
    await advance(0);
    older.resolve([CAPRICORN]);
    await advance(0);
    expect(result.current).toEqual([CAPE_TOWN]);
  });

  it("cancels the request when it unmounts, and a waiting timer never fires", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.holdNext();
    const { unmount, fake } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS);
    const signal = fake.suggestCalls[0]?.options?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
    setup({ query: "town" }, services).unmount();
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(1);
  });

  it("does nothing, and shows nothing, when the host supplies no provider", async () => {
    const services = createFakeServices({ suggestions: undefined });
    const { result, fake } = setup({ query: "cape" }, services);
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(result.current).toEqual([]);
    expect(fake.suggestCalls).toHaveLength(0);
    expect(announce).not.toHaveBeenCalled();
  });

  it("asks once under StrictMode, which mounts its effects twice", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <StrictMode>
        <ServicesProvider services={services}>{children}</ServicesProvider>
      </StrictMode>
    );
    const { result } = renderHook(() => useSuggestions("cape", true), {
      wrapper,
    });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(services.fakes.suggestions.suggestCalls).toHaveLength(1);
    expect(result.current).toEqual([CAPE_TOWN]);
  });

  it("renders on the server with no suggestions and asks nothing", () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    function Count() {
      return <p>{useSuggestions("cape", true).length}</p>;
    }
    const html = renderToString(
      <ServicesProvider services={services}>
        <Count />
      </ServicesProvider>,
    );
    expect(html).toBe("<p>0</p>");
    expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
  });

  it("asks the new provider when the services change under a settled text", async () => {
    const first = createFakeServices();
    const second = createFakeServices();
    second.fakes.suggestions.setDefaultResults([CAPRICORN]);
    let services = first;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ServicesProvider services={services}>{children}</ServicesProvider>
    );
    const { result, rerender } = renderHook(
      () => useSuggestions("cape", true),
      { wrapper },
    );
    await advance(SUGGEST_DEBOUNCE_MS);
    services = second;
    rerender();
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(first.fakes.suggestions.suggestCalls).toHaveLength(1);
    expect(second.fakes.suggestions.suggestCalls).toHaveLength(1);
    expect(result.current).toEqual([CAPRICORN]);
  });

  describe("when the service fails", () => {
    /** Types a new text each time, so each one asks, and lets it fail. */
    async function typeAndFail(
      rerender: (props: Props) => void,
      count: number,
      prefix = "cape",
    ) {
      for (let attempt = 0; attempt < count; attempt += 1) {
        rerender({ query: `${prefix}${attempt}` });
        await advance(SUGGEST_DEBOUNCE_MS);
      }
    }

    it("shows nothing and stays silent for a failure or two", async () => {
      const { result, rerender, fake } = setup({ query: "" });
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT - 1);
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT - 1);
      expect(result.current).toEqual([]);
      expect(announce).not.toHaveBeenCalled();
    });

    it("stops asking for a while after repeated failures, and says so once", async () => {
      const { rerender, fake } = setup({ query: "" });
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT);
      expect(announce.mock.calls).toEqual([UNAVAILABLE]);

      await typeAndFail(rerender, 3, "during");
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT);

      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(rerender, 1, "after");
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT + 1);
      // The service is still down, and the person is not told a second time.
      expect(announce.mock.calls).toEqual([UNAVAILABLE]);
    });

    it("asks again after the cooldown and shows what comes back", async () => {
      const { result, rerender, fake } = setup({ query: "" });
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      fake.setDefaultResults([CAPE_TOWN]);
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(rerender, 1, "back");
      expect(result.current).toEqual([CAPE_TOWN]);
    });

    it("says so again if it fails again after a request has worked", async () => {
      const { rerender, fake } = setup({ query: "" });
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(rerender, 1, "works");
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT, "later");
      expect(
        announce.mock.calls.filter(([m]) => m === UNAVAILABLE[0]),
      ).toHaveLength(2);
    });

    it("stops at once when the service says to slow down", async () => {
      const { rerender, fake } = setup({ query: "" });
      fake.failWith("rate-limited");
      await typeAndFail(rerender, 1);
      expect(announce.mock.calls).toEqual([UNAVAILABLE]);
      await typeAndFail(rerender, 2, "next");
      expect(fake.suggestCalls).toHaveLength(1);
    });

    it("counts only failures that follow one another", async () => {
      const { rerender, fake } = setup({ query: "" });
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT - 1);
      fake.clearFailure();
      await typeAndFail(rerender, 1, "works");
      fake.failWith("failed");
      await typeAndFail(rerender, SUGGEST_FAILURE_LIMIT - 1, "fails");
      // Two failures, one success and two more failures: five asks, never paused.
      expect(fake.suggestCalls).toHaveLength(
        2 * (SUGGEST_FAILURE_LIMIT - 1) + 1,
      );
      expect(announce.mock.calls.map(([m]) => m)).not.toContain(UNAVAILABLE[0]);
    });
  });
});
