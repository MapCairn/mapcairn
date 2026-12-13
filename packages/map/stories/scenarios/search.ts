// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SearchErrorKind, SearchResult } from "@mapcairn/core";
import { userEvent } from "storybook/test";
import { byTestId, typeInto, untilShown } from "../drive";
import type { Scenario } from "../scenario";

/** The search input's test id. */
const INPUT = "location-search-input";

/** Places the fake providers answer with. */
const PLACES: readonly SearchResult[] = [
  {
    id: "cape-town",
    label: "Cape Town",
    secondaryLabel: "Western Cape, South Africa",
    centre: { lat: -33.9249, lng: 18.4241 },
  },
  {
    id: "capricorn",
    label: "Capricorn",
    secondaryLabel: "Limpopo, South Africa",
    centre: { lat: -23.9, lng: 29.4 },
  },
  {
    id: "cape-agulhas",
    label: "Cape Agulhas",
    secondaryLabel: "Western Cape, South Africa",
    centre: { lat: -34.83, lng: 20 },
  },
];

/** Types a query and asks for results with Enter. */
async function search(element: HTMLElement): Promise<void> {
  await typeInto(element, INPUT, "Cape");
  await userEvent.keyboard("{Enter}");
}

/** A search that fails for the reason given. */
function failing(kind: SearchErrorKind): Scenario {
  return {
    tools: "search",
    script: ({ fakes }) => fakes.search.failWith(kind),
    play: ({ element }) => search(element),
  };
}

/** The states of the search box, which has an error for each way the provider can fail. */
export const SEARCH_ERRORS: Readonly<Record<SearchErrorKind, Scenario>> = {
  network: failing("network"),
  unauthorised: failing("unauthorised"),
  "rate-limited": failing("rate-limited"),
  server: failing("server"),
  invalid: failing("invalid"),
};

/** A search that gets no answer while the device says it is offline. */
const OFFLINE: Scenario = {
  tools: "search",
  script: ({ fakes }) => {
    fakes.preferences.set({ online: false });
    fakes.search.failWith("network");
  },
  play: ({ element }) => search(element),
};

/** The states of the search box. */
export const SEARCH_SCENARIOS = {
  Idle: { tools: "search" },
  Suggestions: {
    tools: "search",
    script: ({ fakes }) => fakes.suggestions.setDefaultResults(PLACES),
    play: async ({ element }) => {
      await typeInto(element, INPUT, "Cap");
      await untilShown(element, "location-search-results");
    },
  },
  Searching: {
    tools: "search",
    script: ({ fakes }) => {
      fakes.search.holdNext();
    },
    play: ({ element }) => search(element),
  },
  Results: {
    tools: "search",
    script: ({ fakes }) => fakes.search.setDefaultResults(PLACES),
    play: async ({ element }) => {
      await search(element);
      await byTestId(element, "location-search-results");
    },
  },
  NoResults: {
    tools: "search",
    script: ({ fakes }) => fakes.search.setDefaultResults([]),
    play: ({ element }) => search(element),
  },
  Offline: OFFLINE,
  NetworkError: SEARCH_ERRORS.network,
  AccessRefused: SEARCH_ERRORS.unauthorised,
  RateLimited: SEARCH_ERRORS["rate-limited"],
  ServerError: SEARCH_ERRORS.server,
  Failed: SEARCH_ERRORS.invalid,
} as const satisfies Record<string, Scenario>;
