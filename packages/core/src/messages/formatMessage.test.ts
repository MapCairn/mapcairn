// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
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
    const catalog = new FakeMessageCatalog();
    expect(
      formatMessage(catalog, message("announce.layerOn", { name: "Rain" })),
    ).toBe("Rain is on.");
    expect(catalog.calls).toEqual([
      { key: "announce.layerOn", params: { name: "Rain" } },
    ]);
  });

  it("looks a plural key up with plural, choosing the form from count", () => {
    const catalog = new FakeMessageCatalog();
    expect(
      formatMessage(catalog, message("announce.searchResults", { count: 1 })),
    ).toBe("1 result");
    expect(
      formatMessage(catalog, message("announce.searchResults", { count: 3 })),
    ).toBe("3 results");
  });

  it("uses active plural forms even when the English key is a single form", () => {
    const catalog = new FakeMessageCatalog({
      language: "ar",
      overrides: {
        "app.sheetTitle.settings":
          "zero{zero} one{one} two{two} few{few} many{many} other{other}",
      },
    });
    expect(
      formatMessage(catalog, message("app.sheetTitle.settings", { count: 2 })),
    ).toBe("two");
  });

  it("uses a single active form for an English plural key", () => {
    const catalog = new FakeMessageCatalog({
      overrides: { "announce.searchResults": "Results: {count}" },
    });
    expect(
      formatMessage(catalog, message("announce.searchResults", { count: 2 })),
    ).toBe("Results: 2");
  });

  it("formats a message held in a placeholder first, then the outer one", () => {
    const catalog = new FakeMessageCatalog();
    const text = formatMessage(
      catalog,
      message("announce.locationFound", {
        accuracy: message("units.meter", { count: 25 }),
      }),
    );
    expect(text).toBe("Location found, accuracy about 25 meters");
    expect(catalog.calls.map((call) => call.key)).toEqual([
      "units.meter",
      "announce.locationFound",
    ]);
  });

  it("formats numbers, dates and lists in the catalog's language", () => {
    const german = new FakeMessageCatalog({ language: "de" });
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
    const catalog = new FakeMessageCatalog();
    const joined = joinMessages([one, two, three], "common.followedBy");
    expect(joined && formatMessage(catalog, joined)).toBe(
      "Map image saved. No results Pin removed",
    );
    const commas = joinMessages([one, two], "common.commaJoined");
    expect(commas && formatMessage(catalog, commas)).toBe(
      "Map image saved., No results",
    );
  });
});

describe("formatMessage with a list that holds messages", () => {
  it("formats each message in a list placeholder, so a layer's keyed name is read in the language", () => {
    const catalog = new FakeMessageCatalog({
      overrides: { "basemap.bright.name": "Aardbewings" },
    });
    expect(
      formatMessage(
        catalog,
        message("announce.layersDidNotAnswer", {
          names: [textOrMessage("basemap.bright.name"), "Rain"],
        }),
      ),
    ).toContain("Aardbewings and Rain");
  });
});

describe("formatMessage with a host-keyed text", () => {
  const rivers = { key: "host.layer.name", text: "Rivers" };

  it("reads a host-keyed placeholder in the active language", () => {
    const afrikaans = new FakeMessageCatalog({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    const announcement = message("announce.layerOn", {
      name: textOrMessage(rivers),
    });
    expect(formatMessage(afrikaans, announcement)).toContain("Riviere");
    expect(formatMessage(new FakeMessageCatalog(), announcement)).toContain(
      "Rivers",
    );
  });

  it("reads host-keyed texts inside a list placeholder", () => {
    const catalog = new FakeMessageCatalog({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    expect(
      formatMessage(
        catalog,
        message("announce.layersDidNotAnswer", {
          names: [textOrMessage(rivers), "Rain"],
        }),
      ),
    ).toContain("Riviere and Rain");
  });
});
