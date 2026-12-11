// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { addPlaceLabel, placeSearchContent } from "./placeSearchContent";

const PARIS = { lat: 48.8566, lng: 2.3522 };

describe("placeSearchContent", () => {
  it("says every word of the place search", () => {
    expect(placeSearchContent(new FakeMessageCatalogue())).toEqual({
      heading: "Find a stop",
      form: "Search for a stop",
      input: "Search places to add as a stop",
      placeholder: "Search places",
      submit: "Search",
      nothingMatched: "Nothing matched that search.",
      errors: {
        offline: "You seem to be offline. Check your connection.",
        network: "Search service not reachable. Check your connection.",
        unauthorised: "Access to search was refused.",
        "rate-limited": "Too many searches. Wait a moment.",
        server: "Search had a problem. Try later.",
        invalid: "Search failed. Try again.",
      },
      retry: "Try again",
      placesFound: "Places found",
    });
  });

  it("looks each word up by its key, so a translation reaches it", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.directions.searchHeading": "Soek 'n plek",
        "app.tryAgain": "Probeer weer",
        "error.search.offline": "Jy is aflyn.",
      },
    });

    const content = placeSearchContent(messages);

    expect(content.heading).toBe("Soek 'n plek");
    expect(content.retry).toBe("Probeer weer");
    expect(content.errors.offline).toBe("Jy is aflyn.");
    expect(messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "tools.directions.searchHeading",
        "tools.directions.searchForm",
        "tools.directions.searchInput",
        "tools.directions.searchPlaceholder",
        "tools.search.label",
        "tools.search.nothingMatched",
        "error.search.offline",
        "error.search.network",
        "error.search.unauthorised",
        "error.search.rate-limited",
        "error.search.server",
        "error.search.invalid",
        "app.tryAgain",
        "tools.directions.placesFound",
      ]),
    );
  });
});

describe("addPlaceLabel", () => {
  it("names the place by its label", () => {
    expect(
      addPlaceLabel(new FakeMessageCatalogue(), {
        id: "1",
        label: "Paris",
        centre: PARIS,
      }),
    ).toBe("Add Paris");
  });

  it("adds the second line after a comma, written by the catalogue", () => {
    const messages = new FakeMessageCatalogue();
    expect(
      addPlaceLabel(messages, {
        id: "1",
        label: "Paris",
        secondaryLabel: "France",
        centre: PARIS,
      }),
    ).toBe("Add Paris, France");
    expect(messages.calls.map((call) => call.key)).toContain(
      "common.commaJoined",
    );
  });

  it("leaves out an empty second line", () => {
    expect(
      addPlaceLabel(new FakeMessageCatalogue(), {
        id: "1",
        label: "Paris",
        secondaryLabel: "",
        centre: PARIS,
      }),
    ).toBe("Add Paris");
  });
});
