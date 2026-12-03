// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  computeScaleBar,
  FakeMapAdapter,
  FakeMessageCatalogue,
  formatLatLng,
  formatMessage,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createReadoutContent,
  type ReadoutContentInputs,
  readoutContent,
  SCALE_BAR_MAX_WIDTH_PX,
} from "./readoutContent";

const adapter = new FakeMapAdapter();
adapter.setView({ zoom: 12, center: { lat: -33.9, lng: 18.4 } });
const METRES_PER_PIXEL = adapter.metresPerPixel();
const LATLNG = { lat: -26.2041, lng: 28.0473 };

function content(inputs: Partial<ReadoutContentInputs> = {}) {
  return readoutContent({
    messages: new FakeMessageCatalogue(),
    landmarkName: "Map scale",
    metresPerPixel: METRES_PER_PIXEL,
    units: "metric",
    latlng: null,
    zoom: undefined,
    ...inputs,
  });
}

function expectedBar(units: "metric" | "imperial") {
  return computeScaleBar({
    metresPerPixel: METRES_PER_PIXEL,
    maxWidthPx: SCALE_BAR_MAX_WIDTH_PX,
    units,
    messages: new FakeMessageCatalogue(),
  });
}

describe("readoutContent: the scale bar", () => {
  it.each(["metric", "imperial"] as const)(
    "has the short label, the spoken scale and the share of the widest bar in %s units",
    (units) => {
      const bar = expectedBar(units);

      const { scale } = content({ units });

      expect(scale).toEqual({
        label: bar.label,
        spokenLabel: formatMessage(
          new FakeMessageCatalogue(),
          bar.accessibleLabel,
        ),
        ratio: bar.widthPx / SCALE_BAR_MAX_WIDTH_PX,
      });
      expect(scale?.spokenLabel).toMatch(/^Scale: /);
    },
  );

  it("asks the catalogue for the wording and writes the figure in its language", () => {
    const messages = new FakeMessageCatalogue({
      language: "de",
      overrides: { "scale.label": "Maßstab: {distance}" },
    });

    const { scale } = content({ messages });

    expect(scale?.spokenLabel).toMatch(/^Maßstab: /);
    expect(messages.calls.map((call) => call.key)).toContain("scale.label");
  });

  it.each([
    ["Latin digits when the catalogue asks for them", "latn", false],
    ["the language's own digits otherwise", undefined, true],
  ])("writes the figure in %s", (_name, numberingSystem, native) => {
    const { scale } = content({
      messages: new FakeMessageCatalogue({ language: "fa", numberingSystem }),
    });

    expect(/[۰-۹]/u.test(scale?.label ?? "")).toBe(native);
    expect(/[0-9]/u.test(scale?.label ?? "")).toBe(!native);
  });

  it("is left out while there is no map to measure", () => {
    expect(content({ metresPerPixel: null }).scale).toBeNull();
  });
});

describe("readoutContent: the coordinates and the zoom", () => {
  it("names the landmark as it is told", () => {
    expect(content({ landmarkName: "Map scale (Pine)" }).landmarkName).toBe(
      "Map scale (Pine)",
    );
  });

  it("has nothing to draw under the scale with no position and no zoom", () => {
    expect(content().coordinates).toBeNull();
  });

  it("has the formatted position alone", () => {
    expect(content({ latlng: LATLNG }).coordinates).toEqual({
      position: formatLatLng(LATLNG),
      zoom: null,
    });
  });

  it("has the zoom alone, drawn short and spoken in full, with one decimal at most", () => {
    const messages = new FakeMessageCatalogue();

    const { coordinates } = content({ messages, zoom: 12.46 });

    expect(coordinates).toEqual({
      position: null,
      zoom: { shown: "z 12.5", spoken: "Zoom 12.5" },
    });
    expect(messages.calls).toEqual(
      expect.arrayContaining([
        { key: "chrome.readout.zoomShort", params: { level: "12.5" } },
        { key: "chrome.readout.zoomSpoken", params: { level: "12.5" } },
      ]),
    );
  });

  it("asks for the spoken zoom that follows a position, so the comma moves with the language", () => {
    const messages = new FakeMessageCatalogue();

    const { coordinates } = content({ messages, latlng: LATLNG, zoom: 12.4 });

    expect(coordinates?.zoom?.spoken).toBe(", Zoom 12.4");
    expect(messages.calls).toContainEqual({
      key: "chrome.readout.zoomSpokenAfterPosition",
      params: { level: "12.4" },
    });
  });

  it("writes the zoom in Latin digits when the catalogue asks for them", () => {
    const { coordinates } = content({
      messages: new FakeMessageCatalogue({
        language: "fa",
        numberingSystem: "latn",
      }),
      zoom: 12.5,
    });

    // A right-to-left catalogue isolates the figure inside the sentence.
    expect(coordinates?.zoom?.shown).toBe("z ⁨12.5⁩");
  });
});

describe("createReadoutContent", () => {
  const inputs: ReadoutContentInputs = {
    messages: new FakeMessageCatalogue(),
    landmarkName: "Map scale",
    metresPerPixel: METRES_PER_PIXEL,
    units: "metric",
    latlng: LATLNG,
    zoom: 12,
  };

  it("gives the same object while every input is the same, as the readout draws again on a new one", () => {
    const contentOf = createReadoutContent();

    const first = contentOf(inputs);

    expect(contentOf({ ...inputs })).toBe(first);
  });

  it.each([
    ["the catalogue", { messages: new FakeMessageCatalogue() }],
    ["the landmark's name", { landmarkName: "Scale" }],
    ["the resolution", { metresPerPixel: METRES_PER_PIXEL * 2 }],
    ["the units", { units: "imperial" }],
    ["the position", { latlng: null }],
    ["the zoom", { zoom: undefined }],
  ] as const)("gives a new object when %s changes", (_name, change) => {
    const contentOf = createReadoutContent();
    const first = contentOf(inputs);

    expect(contentOf({ ...inputs, ...change })).not.toBe(first);
  });
});
