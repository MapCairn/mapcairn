// SPDX-License-Identifier: Apache-2.0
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
      errors: {
        offline: "You seem to be offline. Check your connection.",
        network: "Search service not reachable. Check your connection.",
        unauthorised: "Access to search was refused.",
        "rate-limited": "Too many searches. Wait a moment.",
        server: "Search had a problem. Try later.",
        invalid: "Search failed. Try again.",
      },
      retry: "Try again",
      commands: "Commands",
    });
  });

  it("looks each word up by its key, so a translation reaches it", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.search.places": "Soek plekke",
        "app.tryAgain": "Probeer weer",
        "error.search.offline": "Jy is aflyn.",
      },
    });

    const content = searchPillContent(messages, "Soek");

    expect(content.places).toBe("Soek plekke");
    expect(content.retry).toBe("Probeer weer");
    expect(content.errors.offline).toBe("Jy is aflyn.");
    expect(messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "tools.search.places",
        "tools.search.clear",
        "tools.search.label",
        "tools.search.suggestions",
        "tools.search.results",
        "tools.search.searching",
        "tools.search.nothingMatched",
        "error.search.offline",
        "error.search.network",
        "error.search.unauthorised",
        "error.search.rate-limited",
        "error.search.server",
        "error.search.invalid",
        "app.tryAgain",
        "chrome.bar.commands",
      ]),
    );
  });
});
