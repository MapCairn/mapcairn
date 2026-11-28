// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { routeCredits } from "./routeCredits";

const MESSAGES = createMessageCatalogue(
  "af",
  { ...EN_GB_CATALOGUE, "host.credits.fixTheMap": "Maak die kaart reg" },
  EN_GB_CATALOGUE,
);

describe("the credits while a route is drawn", () => {
  it("are the layers' alone when the provider asks for none", () => {
    const layers = [{ text: "Layer", url: "https://layer.example" }];
    expect(routeCredits(undefined, MESSAGES, layers)).toEqual(layers);
  });

  it("come before the layers', read in the active language", () => {
    expect(
      routeCredits(
        [
          { text: "Plain words", url: "http://plain.example" },
          { text: "host.credits.fixTheMap" },
        ],
        MESSAGES,
        [{ text: "Layer" }],
      ),
    ).toEqual([
      { text: "Plain words", url: "http://plain.example" },
      { text: "Maak die kaart reg" },
      { text: "Layer" },
    ]);
  });

  it("list the same words once, whoever gives them, with the first link", () => {
    expect(
      routeCredits(
        [
          { text: "Shared", url: "https://first.example" },
          { text: "Shared", url: "https://second.example" },
        ],
        MESSAGES,
        [{ text: "Shared", url: "https://layer.example" }, { text: "Other" }],
      ),
    ).toEqual([
      { text: "Shared", url: "https://first.example" },
      { text: "Other" },
    ]);
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "/relative", ""])(
    "keep the words and drop the address %j",
    (url) => {
      expect(routeCredits([{ text: "Words", url }], MESSAGES, [])).toEqual([
        { text: "Words" },
      ]);
    },
  );
});
