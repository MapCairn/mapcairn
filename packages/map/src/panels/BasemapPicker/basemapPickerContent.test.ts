// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BASEMAPS,
  type BasemapDefinition,
  createBasemapCatalog,
  DEFAULT_BASEMAP_BACKGROUND,
  FAKE_VECTOR_BASEMAP,
  FakeMessageCatalog,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { basemapPickerContent } from "./basemapPickerContent";

const messages = new FakeMessageCatalog();
const builtIn = createBasemapCatalog(BASEMAPS);
const none: ReadonlySet<string> = new Set();

const { thumbnail: _thumbnail, ...withoutThumbnail } = FAKE_VECTOR_BASEMAP;
const PLAIN: BasemapDefinition = {
  ...withoutThumbnail,
  id: "fake-plain",
  name: "Fake plain",
};

describe("basemapPickerContent", () => {
  it("looks the group name and the unavailable note up by their own keys and the retry label up by the shared one", () => {
    const words = new FakeMessageCatalog({
      overrides: {
        "panels.basemap.groupLabel": "group-word",
        "panels.basemap.unavailable": "unavailable-word",
        "app.tryAgain": "again-word",
      },
    });

    const content = basemapPickerContent(words, builtIn, "positron", none);

    expect(content.groupLabel).toBe("group-word");
    expect(content.unavailableNote).toBe("unavailable-word");
    expect(content.tryAgain).toBe("again-word");
  });

  it("asks the catalog for those three keys, the Map style title and the Map shape words, and no others, when no name is keyed", () => {
    const asked = new FakeMessageCatalog();

    basemapPickerContent(
      asked,
      createBasemapCatalog([PLAIN]),
      "fake-plain",
      none,
    );

    expect(asked.calls.map((call) => call.key).sort()).toEqual([
      "app.tryAgain",
      "panels.basemap.groupLabel",
      "panels.basemap.unavailable",
      "panels.mapStyle.title",
      "settings.mapShape.flat",
      "settings.mapShape.globe",
      "settings.mapShape.label",
    ]);
  });

  it("titles the Map style row and sums it up with the name of the basemap shown", () => {
    const content = basemapPickerContent(messages, builtIn, "liberty", none);

    expect(content.title).toBe("Map style");
    expect(content.summary).toBe("Liberty");
  });

  it("sums an id it does not hold up as the default basemap, by name", () => {
    const fallback = builtIn.resolve("nowhere");
    const content = basemapPickerContent(messages, builtIn, "nowhere", none);

    expect(content.summary).toBe(
      content.tiles.find((tile) => tile.id === fallback.id)?.name,
    );
    expect(content.summary).not.toBe("");
    expect(content.summary).not.toBe("nowhere");
  });

  it("offers the Map shape choices, flat then globe, in the active language", () => {
    const content = basemapPickerContent(messages, builtIn, "positron", none);

    expect(content.shape.label).toBe("Map shape");
    expect(content.shape.options).toEqual([
      { value: "flat", label: "Flat" },
      { value: "globe", label: "Globe" },
    ]);
  });

  it("has one tile for each basemap the catalog offers, in its order", () => {
    const content = basemapPickerContent(messages, builtIn, "positron", none);

    expect(content.tiles.map((tile) => tile.id)).toEqual(
      BASEMAPS.map((basemap) => basemap.id),
    );
  });

  it("marks only the chosen basemap as selected", () => {
    const content = basemapPickerContent(messages, builtIn, "liberty", none);

    expect(
      content.tiles.filter((tile) => tile.selected).map((tile) => tile.id),
    ).toEqual(["liberty"]);
  });

  it("selects the catalog's default for an id it does not hold", () => {
    for (const value of ["nowhere", "auto"]) {
      const content = basemapPickerContent(messages, builtIn, value, none);

      expect(
        content.tiles.filter((tile) => tile.selected).map((tile) => tile.id),
      ).toEqual([builtIn.resolve(value).id]);
    }
  });

  it("reads a keyed name in the active language and a plain name as written", () => {
    const words = new FakeMessageCatalog({
      overrides: { "basemap.dark.name": "Donker" },
    });
    const catalog = createBasemapCatalog([
      { ...PLAIN, id: "keyed", name: "basemap.dark.name" },
      PLAIN,
    ]);

    const content = basemapPickerContent(words, catalog, "keyed", none);

    expect(content.tiles.map((tile) => tile.name)).toEqual([
      "Donker",
      "Fake plain",
    ]);
  });

  it("hands over the preview address of a basemap that has one, and none for one that has none", () => {
    const catalog = createBasemapCatalog([FAKE_VECTOR_BASEMAP, PLAIN]);

    const content = basemapPickerContent(
      messages,
      catalog,
      "fake-vector",
      none,
    );

    expect(content.tiles.map((tile) => tile.preview)).toEqual([
      FAKE_VECTOR_BASEMAP.thumbnail,
      undefined,
    ]);
  });

  it("gives the swatch color of a basemap, else the light default's land color", () => {
    const catalog = createBasemapCatalog([
      { ...PLAIN, id: "dark", swatch: "#22262c" },
      PLAIN,
    ]);

    const content = basemapPickerContent(messages, catalog, "dark", none);

    expect(content.tiles.map((tile) => tile.swatch)).toEqual([
      "#22262c",
      DEFAULT_BASEMAP_BACKGROUND,
    ]);
  });

  it("flags the tiles of the unavailable basemaps and offers a retry only while any is marked", () => {
    const marked = basemapPickerContent(
      messages,
      builtIn,
      "positron",
      new Set(["osm"]),
    );

    expect(
      marked.tiles.filter((tile) => tile.unavailable).map((tile) => tile.id),
    ).toEqual(["osm"]);
    expect(marked.offerRetry).toBe(true);
    expect(
      basemapPickerContent(messages, builtIn, "positron", none).offerRetry,
    ).toBe(false);
  });

  it("offers a retry for a mark on an id the catalog does not hold, as every mark is cleared together", () => {
    const content = basemapPickerContent(
      messages,
      builtIn,
      "positron",
      new Set(["retired"]),
    );

    expect(content.offerRetry).toBe(true);
    expect(content.tiles.some((tile) => tile.unavailable)).toBe(false);
  });
});
