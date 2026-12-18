// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  buildAttribution,
  FAKE_VECTOR_BASEMAP,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { type CreditsContentInputs, creditsContent } from "./creditsContent";

const BASEMAP: BasemapDefinition = {
  ...FAKE_VECTOR_BASEMAP,
  attribution: [
    { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
    { text: "Plain credit" },
  ],
};

const ENGINE_CREDITS = [
  { text: "Sample engine", href: "https://engine.example" },
];

function content(inputs: Partial<CreditsContentInputs> = {}) {
  return creditsContent({
    basemap: BASEMAP,
    engineCredits: ENGINE_CREDITS,
    layerCredits: [],
    aboutLink: undefined,
    messages: new FakeMessageCatalogue(),
    regionName: "Map credits",
    ...inputs,
  });
}

describe("creditsContent", () => {
  it("names the button from the catalogue and the region as given", () => {
    const messages = new FakeMessageCatalogue();

    const words = content({ messages, regionName: "Map credits (Pine)" });

    expect(words.buttonLabel).toBe("Map credits");
    expect(words.regionName).toBe("Map credits (Pine)");
    expect(messages.calls).toContainEqual({
      key: "chrome.attribution.label",
      params: {},
    });
  });

  it("lists the map's credits, the engine's included, then those of the layers", () => {
    const { entries } = content({
      layerCredits: [
        { text: "Credit: Sample provider", href: "https://sample.test/" },
        { text: "Plain layer credit" },
      ],
    });

    expect(entries.map((entry) => entry.text)).toEqual([
      ...buildAttribution(BASEMAP, ENGINE_CREDITS).map((entry) => entry.text),
      "Credit: Sample provider",
      "Plain layer credit",
    ]);
    expect(entries.map((entry) => entry.text)).toContain("Sample engine");
    expect(entries.at(-2)).toEqual({
      text: "Credit: Sample provider",
      href: "https://sample.test/",
    });
  });

  it("lists a layer credit the map already gives only once, keeping the map's", () => {
    const { entries } = content({
      layerCredits: [
        { text: "OpenStreetMap contributors", href: "https://osm.example/" },
      ],
    });

    expect(
      entries.filter((entry) => entry.text === "OpenStreetMap contributors"),
    ).toEqual([
      { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
    ]);
  });

  it("passes on the host's About link", () => {
    const aboutLink = { href: "/about", label: "About us" };

    expect(content({ aboutLink }).about).toEqual(aboutLink);
  });

  it("has no About link when the host gives none", () => {
    expect(content().about).toBeNull();
  });
});
