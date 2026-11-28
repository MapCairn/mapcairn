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

  // A page's provider may be plain JavaScript, so what it gives is not trusted
  // to have the port's shape: the credits are read while the map draws.
  const LAYERS = [{ text: "Layer" }];
  const given = (asked: unknown) => routeCredits(asked, MESSAGES, LAYERS);

  it.each([
    ["null", null],
    ["a string", "Routes by Example"],
    ["a number", 7],
    ["one credit, not a list", { text: "Alone" }],
    ["a function", () => []],
    ["something with a length", { length: 2 }],
  ])("are the layers' alone for %s in place of a list", (_name, asked) => {
    expect(given(asked)).toEqual(LAYERS);
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["a string", "Routes by Example"],
    ["no text", { url: "https://example.org" }],
    ["a number as text", { text: 7 }],
    ["null as text", { text: null }],
    ["empty text", { text: "" }],
    ["blank text", { text: "  \n " }],
    ["a host text with no words", { text: { key: "my.credit" } }],
    ["a host text with no key", { text: { text: "Words" } }],
    ["a host text with blank words", { text: { key: "my.credit", text: " " } }],
    ["a list as text", { text: ["Words"] }],
  ])("skip an entry with %s and keep the rest", (_name, entry) => {
    expect(given([entry, { text: "Good" }])).toEqual([
      { text: "Good" },
      ...LAYERS,
    ]);
  });

  it("skip the holes of a list with gaps", () => {
    const gaps: unknown[] = [];
    gaps[2] = { text: "Good" };
    expect(given(gaps)).toEqual([{ text: "Good" }, ...LAYERS]);
  });

  it.each([
    ["a number", 5],
    ["null", null],
    ["an address object", new URL("https://example.org")],
  ])("keep the words and drop %s in place of an address", (_name, url) => {
    expect(given([{ text: "Words", url }])).toEqual([
      { text: "Words" },
      ...LAYERS,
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
