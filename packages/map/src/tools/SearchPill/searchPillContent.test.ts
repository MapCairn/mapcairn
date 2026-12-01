// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { searchPillContent } from "./searchPillContent";

describe("searchPillContent", () => {
  it("says every word of the pill, with the landmark's name as it was given", () => {
    expect(
      searchPillContent(new FakeMessageCatalogue(), "Search, Map A"),
    ).toEqual({
      landmarkName: "Search, Map A",
      places: "Search places",
      clear: "Clear search",
      submit: "Search",
      suggestions: "Suggestions",
      results: "Search results",
      searching: "Searching...",
      nothingMatched: "Nothing matched that search.",
      unavailable: "Search is unavailable right now. Please try again.",
      retry: "Retry",
    });
  });

  it("looks each word up by its key, so a translation reaches it", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.search.places": "Soek plekke",
        "tools.search.retry": "Probeer weer",
      },
    });

    const content = searchPillContent(messages, "Soek");

    expect(content.places).toBe("Soek plekke");
    expect(content.retry).toBe("Probeer weer");
    expect(messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "tools.search.places",
        "tools.search.clear",
        "tools.search.label",
        "tools.search.suggestions",
        "tools.search.results",
        "tools.search.searching",
        "tools.search.nothingMatched",
        "tools.search.unavailable",
        "tools.search.retry",
      ]),
    );
  });
});
