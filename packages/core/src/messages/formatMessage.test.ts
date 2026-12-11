// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalogue } from "../fakes/FakeMessageCatalogue";
import { formatMessage, joinMessages, message } from "./formatMessage";
import { textOrMessage } from "./resolveText";

describe("message", () => {
  it("pairs a key with its parameters", () => {
    expect(message("announce.layerOn", { name: "Rain" })).toEqual({
      key: "announce.layerOn",
      params: { name: "Rain" },
    });
  });
});

describe("formatMessage", () => {
  it("looks a plain key up with t and its parameters", () => {
    const catalogue = new FakeMessageCatalogue();
    expect(
      formatMessage(catalogue, message("announce.layerOn", { name: "Rain" })),
    ).toBe("Rain is on.");
    expect(catalogue.calls).toEqual([
      { key: "announce.layerOn", params: { name: "Rain" } },
    ]);
  });

  it("looks a plural key up with plural, choosing the form from count", () => {
    const catalogue = new FakeMessageCatalogue();
    expect(
      formatMessage(catalogue, message("announce.searchResults", { count: 1 })),
    ).toBe("1 result");
    expect(
      formatMessage(catalogue, message("announce.searchResults", { count: 3 })),
    ).toBe("3 results");
  });

  it("uses active plural forms even when the English key is a single form", () => {
    const catalogue = new FakeMessageCatalogue({
      language: "ar",
      overrides: {
        "app.sheetTitle.settings":
          "zero{zero} one{one} two{two} few{few} many{many} other{other}",
      },
    });
    expect(
      formatMessage(
        catalogue,
        message("app.sheetTitle.settings", { count: 2 }),
      ),
    ).toBe("two");
  });

  it("uses a single active form for an English plural key", () => {
    const catalogue = new FakeMessageCatalogue({
      overrides: { "announce.searchResults": "Results: {count}" },
    });
    expect(
      formatMessage(catalogue, message("announce.searchResults", { count: 2 })),
    ).toBe("Results: 2");
  });

  it("formats a message held in a placeholder first, then the outer one", () => {
    const catalogue = new FakeMessageCatalogue();
    const text = formatMessage(
      catalogue,
      message("announce.locationFound", {
        accuracy: message("units.metre", { count: 25 }),
      }),
    );
    expect(text).toBe("Location found, accuracy about 25 metres");
    expect(catalogue.calls.map((call) => call.key)).toEqual([
      "units.metre",
      "announce.locationFound",
    ]);
  });

  it("formats numbers, dates and lists in the catalogue's language", () => {
    const german = new FakeMessageCatalogue({ language: "de" });
    expect(
      formatMessage(
        german,
        message("announce.layerLoaded", { name: "Quakes", count: 1234 }),
      ),
    ).toBe("Quakes: 1.234 shown on the map.");
    expect(
      formatMessage(
        german,
        message("format.day", { date: new Date("2026-11-11T00:00:00Z") }),
      ),
    ).toBe("11. November 2026");
    expect(
      formatMessage(
        german,
        message("announce.layersDidNotAnswer", { names: ["Rain", "Flood"] }),
      ),
    ).toBe("Rain und Flood did not answer.");
  });
});

describe("joinMessages", () => {
  const one = message("announce.imageSaved", {});
  const two = message("announce.noResults", {});
  const three = message("announce.pinCleared", {});

  it("is null for no parts and the part itself for one", () => {
    expect(joinMessages([], "common.followedBy")).toBeNull();
    expect(joinMessages([one], "common.followedBy")).toBe(one);
  });

  it("joins several parts in order with the key that places them", () => {
    const catalogue = new FakeMessageCatalogue();
    const joined = joinMessages([one, two, three], "common.followedBy");
    expect(joined && formatMessage(catalogue, joined)).toBe(
      "Map image saved. No results Pin removed",
    );
    const commas = joinMessages([one, two], "common.commaJoined");
    expect(commas && formatMessage(catalogue, commas)).toBe(
      "Map image saved., No results",
    );
  });
});

describe("formatMessage with a list that holds messages", () => {
  it("formats each message in a list placeholder, so a layer's keyed name is read in the language", () => {
    const catalogue = new FakeMessageCatalogue({
      overrides: { "layer.earthquakes.name": "Aardbewings" },
    });
    expect(
      formatMessage(
        catalogue,
        message("announce.layersDidNotAnswer", {
          names: [textOrMessage("layer.earthquakes.name"), "Rain"],
        }),
      ),
    ).toContain("Aardbewings and Rain");
  });
});

describe("formatMessage with a host-keyed text", () => {
  const rivers = { key: "host.layer.name", text: "Rivers" };

  it("reads a host-keyed placeholder in the active language", () => {
    const afrikaans = new FakeMessageCatalogue({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    const announcement = message("announce.layerOn", {
      name: textOrMessage(rivers),
    });
    expect(formatMessage(afrikaans, announcement)).toContain("Riviere");
    expect(formatMessage(new FakeMessageCatalogue(), announcement)).toContain(
      "Rivers",
    );
  });

  it("reads host-keyed texts inside a list placeholder", () => {
    const catalogue = new FakeMessageCatalogue({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    expect(
      formatMessage(
        catalogue,
        message("announce.layersDidNotAnswer", {
          names: [textOrMessage(rivers), "Rain"],
        }),
      ),
    ).toContain("Riviere and Rain");
  });
});
