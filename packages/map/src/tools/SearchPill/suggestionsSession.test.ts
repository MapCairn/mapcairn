// @vitest-environment node
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  formatMessage,
  PortAbortError,
  SearchError,
  type SearchResult,
  type SuggestionProvider,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import {
  createSuggestionsSession,
  MIN_SUGGEST_LENGTH,
  SUGGEST_COOLDOWN_MS,
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_FAILURE_LIMIT,
  type SuggestionsSessionInputs,
} from "./suggestionsSession";

const CAPE_TOWN: SearchResult = {
  id: "ct",
  label: "Cape Town",
  center: { lat: -33.9249, lng: 18.4241 },
};
const CAPRICORN: SearchResult = {
  id: "cp",
  label: "Capricorn",
  center: { lat: -23.9, lng: 29.4 },
};
const UNAVAILABLE = "Suggestions are unavailable. Press Enter to search.";

interface Spoken {
  readonly text: string;
  readonly priority: string | undefined;
}

function setup(
  inputs: Partial<SuggestionsSessionInputs> = {},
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
  const session = createSuggestionsSession({
    announce: () => announce,
    messages: () => services.messages,
    ...inputs,
  });
  const fake = services.fakes.suggestions;
  const provider = services.suggestions;
  const ask = (query: string, enabled = true) => {
    session.update({ query, enabled, provider });
  };
  return { session, services, spoken, fake, provider, ask };
}

async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

describe("createSuggestionsSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with no suggestions and asks nothing", async () => {
    const { session, fake } = setup();
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(session.getSnapshot()).toEqual({ suggestions: [] });
    expect(fake.suggestCalls).toHaveLength(0);
  });

  it("asks nothing until the text has settled, then asks once", async () => {
    const { ask, fake } = setup();
    ask("cap");
    await advance(SUGGEST_DEBOUNCE_MS - 1);
    ask("cape");
    await advance(SUGGEST_DEBOUNCE_MS - 1);
    expect(fake.suggestCalls).toHaveLength(0);
    await advance(1);
    expect(fake.suggestCalls.map((call) => call.query)).toEqual(["cape"]);
  });

  it("shows the suggestions and announces how many, politely", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    const { session, ask, spoken } = setup({}, services);
    ask("cap");
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(session.getSnapshot().suggestions).toEqual([CAPE_TOWN, CAPRICORN]);
    expect(spoken).toEqual([{ text: "2 suggestions", priority: "polite" }]);
  });

  it("shows a place the provider lists twice once, and counts it once", async () => {
    const services = createFakeServices();
    const twin: SearchResult = { ...CAPE_TOWN, id: "ct-boundary" };
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN, twin, CAPRICORN]);
    const { session, ask, spoken } = setup({}, services);
    ask("cap");
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(session.getSnapshot().suggestions).toEqual([CAPE_TOWN, CAPRICORN]);
    expect(spoken).toEqual([{ text: "2 suggestions", priority: "polite" }]);
  });

  it("announces when nothing matches", async () => {
    const { session, ask, spoken } = setup();
    ask("zzz");
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(session.getSnapshot().suggestions).toEqual([]);
    expect(spoken).toEqual([{ text: "No suggestions", priority: "polite" }]);
  });

  it("hands the announcer the count as a key and parameters", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    const messages: unknown[] = [];
    const { ask } = setup(
      { announce: () => (said) => messages.push(said) },
      services,
    );
    ask("cap");
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(messages).toEqual([
      { key: "announce.suggestions", params: { count: 1 } },
    ]);
  });

  it("trims the text it asks about and passes the request's signal", async () => {
    const { ask, fake } = setup();
    ask("  cape  ");
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(fake.suggestCalls.map((call) => call.query)).toEqual(["cape"]);
    expect(fake.suggestCalls[0]?.options?.signal?.aborted).toBe(false);
  });

  it(`asks nothing for fewer than ${MIN_SUGGEST_LENGTH} characters, and ignores spaces`, async () => {
    const { ask, fake } = setup();
    ask("");
    ask("   ");
    ask("ca");
    ask("  ca  ");
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(0);
  });

  it.each([
    "-26.2041, 28.0473",
    "-26.2041,",
    "123",
    "11SPA7234911844",
    "31U 500000 5500000",
    "26.2041 south, 28.04",
    "5 North",
    "ab1",
  ])("asks nothing for %s, which is not a place name", async (query) => {
    const { session, ask, fake } = setup();
    ask(query);
    await advance(SUGGEST_DEBOUNCE_MS * 2);
    expect(fake.suggestCalls).toHaveLength(0);
    expect(session.getSnapshot().suggestions).toEqual([]);
  });

  it.each(["Route 66 North", "12 Main St", "Café", "1 Dec 2015"])(
    "asks about %s, which has a word in it",
    async (query) => {
      const { ask, fake } = setup();
      ask(query);
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(fake.suggestCalls).toHaveLength(1);
    },
  );

  it("reads the announcer and the catalog afresh each time it needs them", async () => {
    const first = createFakeServices();
    const second = createFakeServices();
    first.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    let current = first;
    const heard: string[] = [];
    const announceFor =
      (name: string): Announce =>
      (said) => {
        heard.push(`${name}:${typeof said === "string" ? said : said.key}`);
      };
    const { session, provider } = setup(
      {
        announce: () => announceFor(current === first ? "first" : "second"),
        messages: () => current.messages,
      },
      first,
    );
    session.update({ query: "cape", enabled: true, provider });
    await advance(SUGGEST_DEBOUNCE_MS);
    current = second;
    session.update({ query: "-26.2, 28.0", enabled: true, provider });
    session.update({ query: "town", enabled: true, provider });
    await advance(SUGGEST_DEBOUNCE_MS);
    expect(heard).toEqual([
      "first:announce.suggestions",
      "second:announce.suggestions",
    ]);
    expect(
      second.fakes.messages.calls.map((call) => call.key).length,
    ).toBeGreaterThan(0);
  });

  describe("what it tells a listener", () => {
    it("keeps the snapshot until something changes, then replaces it", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask } = setup({}, services);
      const empty = session.getSnapshot();
      expect(session.getSnapshot()).toBe(empty);
      ask("ca");
      expect(session.getSnapshot()).toBe(empty);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      const shown = session.getSnapshot();
      expect(shown).not.toBe(empty);
      expect(session.getSnapshot()).toBe(shown);
    });

    it("calls a listener once for each change, and not after it stops", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask } = setup({}, services);
      const listener = vi.fn();
      const stop = session.subscribe(listener);
      ask("cape");
      expect(listener).not.toHaveBeenCalled();
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(listener).toHaveBeenCalledTimes(1);
      ask("ca");
      expect(listener).toHaveBeenCalledTimes(2);
      ask("c");
      expect(listener).toHaveBeenCalledTimes(2);
      stop();
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it("does not call a listener again for the same array, but still announces", async () => {
      const same: readonly SearchResult[] = [CAPE_TOWN];
      const services = createFakeServices({
        suggestions: { suggest: () => Promise.resolve(same) },
      });
      const { session, ask, spoken } = setup({}, services);
      const listener = vi.fn();
      session.subscribe(listener);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("cape t");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(session.getSnapshot().suggestions).toBe(same);
      expect(spoken).toHaveLength(2);
    });

    it("lets a listener stop itself while it is being called", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask } = setup({}, services);
      const later = vi.fn();
      const stopFirst = session.subscribe(() => stopFirst());
      session.subscribe(later);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(later).toHaveBeenCalledTimes(1);
    });

    it("never starts anything or calls a listener when subscribed", async () => {
      const { session, fake } = setup();
      const listener = vi.fn();
      session.subscribe(listener);
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(listener).not.toHaveBeenCalled();
      expect(fake.suggestCalls).toHaveLength(0);
    });
  });

  describe("when the request changes", () => {
    it("clears what it showed when the text becomes too short", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("ca");
      expect(session.getSnapshot().suggestions).toEqual([]);
    });

    it("clears what it showed when it is disabled, and asks nothing more", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask, fake } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("cape", false);
      expect(session.getSnapshot().suggestions).toEqual([]);
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(1);
    });

    it("keeps what it showed while the next text waits to settle", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("cape t");
      expect(session.getSnapshot().suggestions).toEqual([CAPE_TOWN]);
    });

    it("does not ask again, or abort the request in flight, when only the spaces change", async () => {
      const services = createFakeServices();
      const held = services.fakes.suggestions.holdNext();
      const { ask, fake } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      const signal = fake.suggestCalls[0]?.options?.signal;
      ask("cape ");
      ask(" cape");
      expect(signal?.aborted).toBe(false);
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(1);
      held.resolve([CAPE_TOWN]);
    });

    it("does not restart the wait when the same request is made again", async () => {
      const { ask, fake } = setup();
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS - 1);
      ask("cape");
      await advance(1);
      expect(fake.suggestCalls).toHaveLength(1);
    });

    it("cancels the request in flight when the text changes, and drops its answer", async () => {
      const services = createFakeServices();
      const held = services.fakes.suggestions.holdNext();
      const { session, ask, fake, spoken } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      const signal = fake.suggestCalls[0]?.options?.signal;
      expect(signal?.aborted).toBe(false);
      ask("cape t");
      expect(signal?.aborted).toBe(true);
      held.resolve([CAPRICORN]);
      await advance(0);
      expect(session.getSnapshot().suggestions).toEqual([]);
      expect(spoken).toEqual([]);
    });

    it("drops an answer that arrives late, even from a service that ignores its signal", async () => {
      const answers: Array<(results: readonly SearchResult[]) => void> = [];
      const services = createFakeServices({
        suggestions: {
          suggest: () =>
            new Promise<readonly SearchResult[]>((resolve) => {
              answers.push(resolve);
            }),
        },
      });
      const { session, ask, spoken } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("capri");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(answers).toHaveLength(2);
      answers[1]?.([CAPRICORN]);
      answers[0]?.([CAPE_TOWN]);
      await advance(0);
      expect(session.getSnapshot().suggestions).toEqual([CAPRICORN]);
      expect(spoken).toEqual([{ text: "1 suggestion", priority: "polite" }]);
    });

    it("drops a late answer when the request becomes ineligible", async () => {
      const services = createFakeServices();
      const held = services.fakes.suggestions.holdNext();
      const { session, ask, spoken } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      ask("ca");
      held.resolve([CAPE_TOWN]);
      await advance(0);
      expect(session.getSnapshot().suggestions).toEqual([]);
      expect(spoken).toEqual([]);
    });

    it("asks the provider it was last given, and asks again when that changes", async () => {
      const first = createFakeServices();
      const second = createFakeServices();
      const { session, ask, fake } = setup({}, first);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS - 1);
      session.update({
        query: "cape",
        enabled: true,
        provider: second.suggestions,
      });
      await advance(SUGGEST_DEBOUNCE_MS - 1);
      expect(fake.suggestCalls).toHaveLength(0);
      await advance(1);
      expect(second.fakes.suggestions.suggestCalls).toHaveLength(1);
      expect(fake.suggestCalls).toHaveLength(0);
    });

    it("shows nothing and asks nothing when the host has no provider, and clears what it had", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask, spoken } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      spoken.length = 0;
      session.update({ query: "cape", enabled: true, provider: undefined });
      expect(session.getSnapshot().suggestions).toEqual([]);
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(spoken).toEqual([]);
      expect(services.fakes.suggestions.suggestCalls).toHaveLength(1);
    });
  });

  describe("dispose", () => {
    it("aborts the request in flight without changing the snapshot", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask, fake } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      const shown = session.getSnapshot();
      const held = services.fakes.suggestions.holdNext();
      ask("cape t");
      await advance(SUGGEST_DEBOUNCE_MS);
      const signal = fake.suggestCalls[1]?.options?.signal;
      session.dispose();
      expect(signal?.aborted).toBe(true);
      held.resolve([CAPRICORN]);
      await advance(0);
      expect(session.getSnapshot()).toBe(shown);
    });

    it("clears a waiting timer, so nothing is asked afterwards", async () => {
      const { session, ask, fake } = setup();
      ask("cape");
      expect(vi.getTimerCount()).toBe(1);
      session.dispose();
      expect(vi.getTimerCount()).toBe(0);
      await advance(SUGGEST_DEBOUNCE_MS * 2);
      expect(fake.suggestCalls).toHaveLength(0);
    });

    it("leaves a session that can be asked again, with the same request", async () => {
      const { session, ask, fake } = setup();
      ask("cape");
      session.dispose();
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(fake.suggestCalls).toHaveLength(1);
    });

    it("can be called twice", () => {
      const { session } = setup();
      session.dispose();
      expect(() => session.dispose()).not.toThrow();
    });
  });

  describe("when the service fails", () => {
    /** Types a new text each time, so each one asks, and lets it fail. */
    async function typeAndFail(
      ask: (query: string) => void,
      count: number,
      prefix = "cape",
    ) {
      for (let attempt = 0; attempt < count; attempt += 1) {
        ask(`${prefix}${attempt}`);
        await advance(SUGGEST_DEBOUNCE_MS);
      }
    }

    it("clears the suggestions it showed when a later request fails", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask, fake } = setup({}, services);
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      fake.failWith("invalid");
      ask("cape t");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(session.getSnapshot().suggestions).toEqual([]);
    });

    it("stays silent for a failure or two", async () => {
      const { ask, fake, spoken } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT - 1);
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT - 1);
      expect(spoken).toEqual([]);
    });

    it("stops asking after repeated failures, and says so once, politely", async () => {
      const { ask, fake, spoken } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      expect(spoken).toEqual([{ text: UNAVAILABLE, priority: "polite" }]);
      await typeAndFail(ask, 3, "during");
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT);
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(ask, 1, "after");
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT + 1);
      expect(spoken).toHaveLength(1);
    });

    it("does not ask a moment before the cooldown ends", async () => {
      const { ask, fake } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      await advance(SUGGEST_COOLDOWN_MS - SUGGEST_DEBOUNCE_MS - 1);
      ask("early");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT);
    });

    it("asks again at the moment the cooldown ends", async () => {
      const { ask, fake } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      await advance(SUGGEST_COOLDOWN_MS - SUGGEST_DEBOUNCE_MS);
      ask("on time");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT + 1);
    });

    it("asks again after the cooldown when the device's clock was set back", async () => {
      const { ask, fake } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      vi.setSystemTime(Date.now() - 60 * SUGGEST_COOLDOWN_MS);
      await advance(SUGGEST_COOLDOWN_MS);
      ask("back again");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(fake.suggestCalls).toHaveLength(SUGGEST_FAILURE_LIMIT + 1);
    });

    it("shows what comes back after the cooldown", async () => {
      const { session, ask, fake } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      fake.setDefaultResults([CAPE_TOWN]);
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(ask, 1, "back");
      expect(session.getSnapshot().suggestions).toEqual([CAPE_TOWN]);
    });

    it("clears the suggestions while it is paused", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const { session, ask, fake } = setup({}, services);
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(ask, 1, "works");
      expect(session.getSnapshot().suggestions).toEqual([CAPE_TOWN]);
      fake.failWith("rate-limited");
      await typeAndFail(ask, 1, "limited");
      ask("paused");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(session.getSnapshot().suggestions).toEqual([]);
    });

    it("says so again if it fails again after a request has worked", async () => {
      const { ask, fake, spoken } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT);
      fake.clearFailure();
      await advance(SUGGEST_COOLDOWN_MS);
      await typeAndFail(ask, 1, "works");
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT, "later");
      expect(spoken.filter((said) => said.text === UNAVAILABLE)).toHaveLength(
        2,
      );
    });

    it("stops at once when the service says to slow down", async () => {
      const { ask, fake, spoken } = setup();
      fake.failWith("rate-limited");
      await typeAndFail(ask, 1);
      expect(spoken).toEqual([{ text: UNAVAILABLE, priority: "polite" }]);
      await typeAndFail(ask, 2, "next");
      expect(fake.suggestCalls).toHaveLength(1);
    });

    it("counts a failure that is not a search error, and pauses at the limit", async () => {
      const failing: SuggestionProvider = {
        suggest: () => Promise.reject(new Error("boom")),
      };
      const { session, spoken } = setup();
      for (let attempt = 0; attempt < SUGGEST_FAILURE_LIMIT; attempt += 1) {
        session.update({
          query: `cape${attempt}`,
          enabled: true,
          provider: failing,
        });
        await advance(SUGGEST_DEBOUNCE_MS);
      }
      expect(spoken).toEqual([{ text: UNAVAILABLE, priority: "polite" }]);
    });

    it("does not pause for one non-rate-limit search error", async () => {
      const failing: SuggestionProvider = {
        suggest: () => Promise.reject(new SearchError("network")),
      };
      const { session, spoken } = setup();
      session.update({ query: "cape", enabled: true, provider: failing });
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(spoken).toEqual([]);
    });

    it("counts only failures that follow one another", async () => {
      const { ask, fake, spoken } = setup();
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT - 1);
      fake.clearFailure();
      await typeAndFail(ask, 1, "works");
      fake.failWith("invalid");
      await typeAndFail(ask, SUGGEST_FAILURE_LIMIT - 1, "fails");
      expect(fake.suggestCalls).toHaveLength(
        2 * (SUGGEST_FAILURE_LIMIT - 1) + 1,
      );
      expect(spoken.map((said) => said.text)).not.toContain(UNAVAILABLE);
    });

    it("does not count an abort it did not cause as a failure", async () => {
      const aborting: SuggestionProvider = {
        suggest: () => Promise.reject(new PortAbortError()),
      };
      const { session, spoken } = setup();
      for (let attempt = 0; attempt < SUGGEST_FAILURE_LIMIT + 1; attempt += 1) {
        session.update({
          query: `cape${attempt}`,
          enabled: true,
          provider: aborting,
        });
        await advance(SUGGEST_DEBOUNCE_MS);
      }
      expect(spoken).toEqual([]);
    });

    it("does not count or announce a failure that arrives after the text changed", async () => {
      let reject: (error: unknown) => void = () => undefined;
      const slow: SuggestionProvider = {
        suggest: () =>
          new Promise<readonly SearchResult[]>((_resolve, fail) => {
            reject = fail;
          }),
      };
      const { session, ask, fake, spoken } = setup();
      for (let attempt = 0; attempt < SUGGEST_FAILURE_LIMIT; attempt += 1) {
        session.update({
          query: `cape${attempt}`,
          enabled: true,
          provider: slow,
        });
        await advance(SUGGEST_DEBOUNCE_MS);
        session.update({ query: "ca", enabled: true, provider: slow });
        reject(new SearchError("invalid"));
        await advance(0);
      }
      ask("cape");
      await advance(SUGGEST_DEBOUNCE_MS);
      expect(spoken.map((said) => said.text)).toEqual(["No suggestions"]);
      expect(fake.suggestCalls).toHaveLength(1);
    });
  });
});
