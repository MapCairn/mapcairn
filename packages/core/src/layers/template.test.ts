// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { FakeMessageCatalogue } from "../fakes/FakeMessageCatalogue";
import { createFormatterRegistry } from "./formatters";
import { readPath } from "./paths";
import {
  fillTileUrlTemplate,
  fillUrlTemplate,
  formatTemplate,
  parseTemplate,
  resolveLayerTemplate,
} from "./template";

describe("readPath", () => {
  const value = {
    properties: { mag: 4.2, url: { geometry: "https://a.test/g" } },
    geometry: { coordinates: [18.4, -33.9, 10.5] },
  };

  it("reads nested keys and array indexes by dotted path", () => {
    expect(readPath(value, "properties.mag")).toBe(4.2);
    expect(readPath(value, "properties.url.geometry")).toBe("https://a.test/g");
    expect(readPath(value, "geometry.coordinates.2")).toBe(10.5);
  });

  it("returns undefined for a missing step or a step through a primitive", () => {
    expect(readPath(value, "properties.missing.deeper")).toBeUndefined();
    expect(readPath(value, "properties.mag.deeper")).toBeUndefined();
    expect(readPath(null, "a")).toBeUndefined();
  });

  it("never reads inherited properties", () => {
    expect(readPath({}, "constructor")).toBeUndefined();
    expect(readPath({ a: {} }, "a.__proto__")).toBeUndefined();
  });
});

describe("parseTemplate", () => {
  it("lists each placeholder with its optional formatter, in order", () => {
    expect(
      parseTemplate("M {value|number} at {time|relative}, {place}"),
    ).toEqual([
      { name: "value", formatter: "number" },
      { name: "time", formatter: "relative" },
      { name: "place" },
    ]);
  });

  it("finds nothing in plain text", () => {
    expect(parseTemplate("no placeholders")).toEqual([]);
  });
});

describe("fillUrlTemplate", () => {
  it("fills variables, encoding each value", () => {
    expect(
      fillUrlTemplate("https://a.test/{feed}.geojson?q={q}", {
        feed: "2.5_day",
        q: "a b&c",
      }),
    ).toBe("https://a.test/2.5_day.geojson?q=a%20b%26c");
  });

  it("fills {x} and {y} as ordinary variables, as an identify URL needs", () => {
    expect(
      fillUrlTemplate("https://a.test/?i={x}&j={y}", { x: "12", y: "13" }),
    ).toBe("https://a.test/?i=12&j=13");
  });

  it("throws on a variable with no value, so a broken definition fails loudly", () => {
    expect(() => fillUrlTemplate("https://a.test/{missing}", {})).toThrow(
      /missing/,
    );
  });

  it("does not take a value from what every object inherits", () => {
    expect(() => fillUrlTemplate("https://a.test/{constructor}", {})).toThrow(
      /constructor/,
    );
  });
});

describe("formatTemplate", () => {
  const formatters = createFormatterRegistry();
  const context = {
    now: Date.UTC(2026, 10, 9, 12, 0, 0),
    catalogue: new FakeMessageCatalogue(),
  };

  it("fills fields through named formatters", () => {
    expect(
      formatTemplate(
        "Magnitude {value|number}, {depth|km} deep",
        { value: 4.25, depth: 10 },
        formatters,
        context,
      ),
    ).toBe("Magnitude 4.3, 10 km deep");
  });

  it("uses a host translation while preserving and reordering source fields", () => {
    const catalogue = new FakeMessageCatalogue({
      layerTemplates: {
        "example.magnitude": "{place}: magnitude {value|number}",
      },
    });
    expect(
      formatTemplate(
        {
          key: "example.magnitude",
          text: "Magnitude {value|number} at {place}",
        },
        { place: "Alpha", value: 4.25 },
        formatters,
        { ...context, catalogue },
      ),
    ).toBe("Alpha: magnitude 4.3");
  });

  it("uses the source when a translation changes the fields or formatter", () => {
    const template = {
      key: "example.magnitude",
      text: "{place}: magnitude {value|number}",
    };
    for (const translation of [
      "{place}: magnitude",
      "{place}: magnitude {value}",
      "{place}: magnitude {value|number} {value|number}",
    ]) {
      const catalogue = new FakeMessageCatalogue({
        layerTemplates: { "example.magnitude": translation },
      });
      expect(
        formatTemplate(template, { place: "Alpha", value: 4.25 }, formatters, {
          ...context,
          catalogue,
        }),
      ).toBe("Alpha: magnitude 4.3");
    }
  });

  it.each([
    ["blank", ""],
    ["field", "Magnitude {place|number}"],
    ["formatter", "Magnitude {value}"],
  ])("warns once when a supplied %s translation is invalid", (_kind, text) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const template = {
        key: "example.magnitude",
        text: "Magnitude {value|number}",
      };
      const catalogue = new FakeMessageCatalogue({
        language: "af",
        layerTemplates: { "example.magnitude": text },
      });

      expect(resolveLayerTemplate(template, catalogue)).toBe(template.text);
      expect(resolveLayerTemplate(template, catalogue)).toBe(template.text);
      expect(warn).toHaveBeenCalledOnce();
      expect(warn).toHaveBeenCalledWith(
        'MessageCatalogue: "af" has an invalid layer template translation for "example.magnitude"; falling back to source text.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("warns and uses a whitespace-only source when its supplied translation is blank", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const template = { key: "example.unit", text: "  " };
      const catalogue = new FakeMessageCatalogue({
        language: "af",
        layerTemplates: { "example.unit": " " },
      });

      expect(resolveLayerTemplate(template, catalogue)).toBe(template.text);
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });

  it("warns when a whitespace-only source is supplied as its translation", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const template = { key: "example.unit", text: "  " };
      const catalogue = new FakeMessageCatalogue({
        layerTemplates: { "example.unit": template.text },
      });

      expect(resolveLayerTemplate(template, catalogue)).toBe(template.text);
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });

  it("does not warn for a missing or source-language layer template", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const template = {
        key: "example.magnitude",
        text: "Magnitude {value|number}",
      };
      expect(resolveLayerTemplate(template, new FakeMessageCatalogue())).toBe(
        template.text,
      );
      expect(
        resolveLayerTemplate(
          template,
          new FakeMessageCatalogue({
            layerTemplates: { "example.magnitude": template.text },
          }),
        ),
      ).toBe(template.text);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("uses the source when a translation is missing or inherited", () => {
    const catalogue = new FakeMessageCatalogue({
      layerTemplates: Object.create({
        "example.magnitude": "Translated {value|number}",
      }),
    });
    expect(
      formatTemplate(
        {
          key: "example.magnitude",
          text: "Magnitude {value|number}",
        },
        { value: 4.25 },
        formatters,
        { ...context, catalogue },
      ),
    ).toBe("Magnitude 4.3");
  });

  it("writes a field with no formatter as text", () => {
    expect(
      formatTemplate(
        "{place} ({tsunami})",
        { place: "Off Chile", tsunami: true },
        formatters,
        context,
      ),
    ).toBe("Off Chile (true)");
  });

  it("returns null when every field it names is missing, so the line is left out", () => {
    expect(
      formatTemplate("{depth|km} deep", { depth: null }, formatters, context),
    ).toBeNull();
    expect(formatTemplate("{nothing}", {}, formatters, context)).toBeNull();
  });

  it("writes an empty string for one missing field among others", () => {
    expect(formatTemplate("{a} and {b}", { a: "x" }, formatters, context)).toBe(
      "x and ",
    );
  });

  it("returns plain text unchanged", () => {
    expect(formatTemplate("Fixed", {}, formatters, context)).toBe("Fixed");
  });

  it("does not take a field from what every object inherits", () => {
    expect(formatTemplate("{constructor}", {}, formatters, context)).toBeNull();
  });

  it("falls back to text when a formatter is not registered", () => {
    expect(formatTemplate("{a|unknown}", { a: 3 }, formatters, context)).toBe(
      "3",
    );
  });
});

describe("fillTileUrlTemplate", () => {
  it("fills the variables it has values for and leaves every other placeholder for the engine", () => {
    expect(
      fillTileUrlTemplate(
        "https://t.test/{date}/{z}/{y}/{x}.jpg?b={bbox-epsg-3857}",
        { date: "2026-11-08" },
      ),
    ).toBe("https://t.test/2026-11-08/{z}/{y}/{x}.jpg?b={bbox-epsg-3857}");
  });

  it("encodes each value it fills", () => {
    expect(fillTileUrlTemplate("https://t.test/{q}/{z}", { q: "a b&c" })).toBe(
      "https://t.test/a%20b%26c/{z}",
    );
  });

  it("does not take a value from what every object inherits", () => {
    expect(fillTileUrlTemplate("https://t.test/{constructor}", {})).toBe(
      "https://t.test/{constructor}",
    );
  });
});
