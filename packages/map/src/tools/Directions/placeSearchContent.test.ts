// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { addPlaceLabel, placeSearchContent } from "./placeSearchContent";

const PARIS = { lat: 48.8566, lng: 2.3522 };

describe("placeSearchContent", () => {
  it("says every word of the place search", () => {
    expect(placeSearchContent(new FakeMessageCatalogue())).toEqual({
      heading: "Add a stop by search",
      form: "Search for a stop",
      input: "Search for a place to add as a stop",
      placeholder: "Search for a place",
      submit: "Search",
      nothingMatched: "Nothing matched that search.",
      errors: {
        offline:
          "You appear to be offline. Check your connection and try again.",
        "rate-limited":
          "Too many searches in a short time. Wait a moment and try again.",
        failed: "Search did not work. Try again in a moment.",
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
        "tools.search.retry": "Probeer weer",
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
        "error.search.rate-limited",
        "error.search.failed",
        "tools.search.retry",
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
