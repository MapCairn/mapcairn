// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_LAYERS,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  SAMPLE_VECTOR_LAYER,
} from "../fakes/layerFixtures";
import { createDecoderRegistry } from "./decoders";
import { createFormatterRegistry } from "./formatters";
import { assertValidDefinitions, validateLayerDefinition } from "./validate";

const options = {
  decoders: createDecoderRegistry(),
  urlPlaceholders: ["z", "x", "y"],
  formatters: createFormatterRegistry(),
};

type Json = Record<string, unknown>;

/** A deep copy that a test can change freely. */
function copy<T>(value: T): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

function problems(value: unknown): string[] {
  return validateLayerDefinition(value, options);
}

describe("validateLayerDefinition", () => {
  it("accepts every sample definition", () => {
    for (const definition of [
      ...SAMPLE_LAYERS,
      SAMPLE_TIME_LAYER,
      SAMPLE_IDENTIFY_LAYER,
    ]) {
      expect(problems(definition)).toEqual([]);
    }
  });

  it.each([null, true])(
    "accepts a category whose value is %s, which a field can hold",
    (value) => {
      const definition = copy(SAMPLE_ALERT_LAYER);
      const { color } = definition.style as Json;
      ((color as Json).categories as Json[])[0] = {
        ...((color as Json).categories as Json[])[0],
        value,
      };
      expect(problems(definition)).toEqual([]);
    },
  );

  it("accepts a host-keyed text wherever a definition writes reader-facing words", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    definition.name = { key: "sample.name", text: "Sample points" };
    definition.description = { key: "sample.description", text: "Points." };
    definition.group = { key: "sample.group", text: "Samples" };
    definition.emptyText = { key: "sample.empty", text: "None." };
    (definition.card as Json).link = {
      field: "title",
      label: { key: "sample.link", text: "Report" },
    };
    definition.disclaimer = { key: "sample.disclaimer", text: "Indicative." };
    expect(problems(definition)).toEqual([]);
    const identify = copy(SAMPLE_IDENTIFY_LAYER);
    const identifyCard = (identify.identify as Json).card as Json;
    identifyCard.link = {
      field: "title",
      label: { key: "sample.link", text: "Report" },
    };
    expect(problems(identify)).toEqual([]);
    identifyCard.link = { field: "title", label: { key: "", text: "Report" } };
    expect(problems(identify)).toContain(
      "identify.card.link: must name a field and have a label",
    );
  });

  it("rejects a host-keyed text with no key or no source text", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    definition.name = { key: "", text: "Sample points" };
    definition.group = { key: "sample.group", text: " " };
    definition.description = { text: "Points." };
    const shape =
      "must be non-empty text, or an object with a non-empty key and text";
    expect(problems(definition)).toEqual(
      expect.arrayContaining([
        `name: ${shape}`,
        `group: ${shape}`,
        `description: ${shape}`,
      ]),
    );
  });

  it("accepts a definition that still carries the removed layer-level data cost", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    definition.dataCost = "about 30 KB";
    expect(problems(definition)).toEqual([]);
  });

  it("ignores extra properties on a host-keyed text", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    definition.name = { key: "sample.name", text: "Sample", note: "later" };
    expect(problems(definition)).toEqual([]);
  });

  it("keeps legal attribution text plain", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    definition.attribution = [
      { text: { key: "sample.credit", text: "Credit" } },
    ];
    expect(problems(definition)).toContain(
      "attribution[0].text: must be non-empty text",
    );
  });

  it("validates the source fields of keyed card and list templates", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    const card = definition.card as Json;
    card.title = { key: "sample.title", text: "{title}" };
    card.lines = [{ key: "sample.value", text: "Value {value|number}" }];
    const list = definition.list as Json;
    list.secondary = {
      key: "sample.secondary",
      text: "At {time|relative}",
    };
    expect(problems(definition)).toEqual([]);
    card.lines = [{ key: "sample.value", text: "Value {missing|number}" }];
    expect(problems(definition)).toContain(
      "card.lines[0]: {missing} is not a field",
    );
  });

  it("rejects malformed keyed templates", () => {
    for (const template of [
      { key: "", text: "{title}" },
      { key: 3, text: "{title}" },
      { key: "sample.title", text: 3 },
      { key: "sample.title" },
    ]) {
      const definition = copy(SAMPLE_FEED_LAYER);
      (definition.card as Json).title = template;
      expect(problems(definition)).toContain(
        "card.title: must be non-empty text",
      );
    }
  });

  it("keeps vector-tile labels as one plain property name", () => {
    const definition = copy(SAMPLE_VECTOR_LAYER);
    const sourceLayer = (definition.sourceLayers as Json[])[0] as Json;
    const style = sourceLayer.style as Json;
    (style.label as Json).template = {
      key: "sample.vector-label",
      text: "{name}",
    };

    expect(problems(definition)).toContain(
      "sourceLayers[0].style.label.template: must be a single tile property such as {name}",
    );
  });

  it("rejects something that is not an object", () => {
    expect(problems("layer")).toEqual(["definition: must be an object"]);
    expect(problems(null)).toEqual(["definition: must be an object"]);
  });

  /** Each case breaks one thing and names the problem it must report. */
  const cases: [string, Json, (d: Json) => void, string][] = [
    [
      "a bad id",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.id = "Bad Id";
      },
      "id:",
    ],
    [
      "an empty name",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.name = "";
      },
      "name:",
    ],
    [
      "a missing description",
      SAMPLE_FEED_LAYER,
      (d) => {
        delete d.description;
      },
      "description:",
    ],
    [
      "a missing group",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.group = 3;
      },
      "group:",
    ],
    [
      "no attribution",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.attribution = [];
      },
      "attribution:",
    ],
    [
      "an attribution with no text",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.attribution = [{ text: "" }];
      },
      "attribution[0].text:",
    ],
    [
      "an attribution link that is not https",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.attribution = [{ text: "A", href: "http://a.test" }];
      },
      "attribution[0].href: must be an https URL",
    ],
    [
      "an attribution link under its old name",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.attribution = [{ text: "A", url: "https://a.test" }];
      },
      "attribution[0].url: renamed to href",
    ],
    [
      "an empty disclaimer",
      SAMPLE_ALERT_LAYER,
      (d) => {
        d.disclaimer = "";
      },
      "disclaimer:",
    ],
    [
      "controls that are not a list",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.controls = {};
      },
      "controls:",
    ],
    [
      "a control that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as unknown[])[0] = 1;
      },
      "controls[0]:",
    ],
    [
      "an unknown control kind",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[0].kind = "dial";
      },
      "controls[0].kind:",
    ],
    [
      "a bad control id",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[0].id = "1x";
      },
      "controls[0].id:",
    ],
    [
      "a duplicate control id",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[1].id = "window";
      },
      "controls[1].id: duplicate",
    ],
    [
      "a control with no label",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[0].label = "";
      },
      "controls[0].label:",
    ],
    [
      "a segmented control with no options",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[0].options = [];
      },
      "controls[0].options:",
    ],
    [
      "a segmented option with a bad value",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.controls as Json[])[0].options as Json[])[0].value = "A B";
      },
      "controls[0].options[0].value:",
    ],
    [
      "a segmented option with no label",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.controls as Json[])[0].options as Json[])[0].label = "";
      },
      "controls[0].options[0].label:",
    ],
    [
      "duplicate segmented options",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.controls as Json[])[0].options as Json[])[1].value = "hour";
      },
      "controls[0].options[1].value: duplicate",
    ],
    [
      "a segmented default that is not an option",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[0].default = "week";
      },
      "controls[0].default:",
    ],
    [
      "a switch default that is not a boolean",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[1].default = "no";
      },
      "controls[1].default:",
    ],
    [
      "a condition on an unknown control",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[1].enabledWhen = {
          control: "nope",
          in: ["day"],
        };
      },
      "controls[1].enabledWhen:",
    ],
    [
      "a condition with a value its control lacks",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[1].enabledWhen = {
          control: "window",
          in: ["year"],
        };
      },
      "controls[1].enabledWhen:",
    ],
    [
      "a condition that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.controls as Json[])[1].enabledWhen = "window";
      },
      "controls[1].enabledWhen:",
    ],
    [
      "a date bound that is not a date",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.controls as Json[])[0].min = "2024-13-01";
      },
      "controls[0].min:",
    ],
    [
      "a relative date that is negative",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.controls as Json[])[0].max = { daysAgo: -1 };
      },
      "controls[0].max:",
    ],
    [
      "a fixed date range that is backwards",
      SAMPLE_TILE_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: "2025-01-02",
          max: "2025-01-01",
          default: "2025-01-01",
        });
      },
      "controls[0]: min is after max",
    ],
    [
      "a fixed default outside a fixed range",
      SAMPLE_TILE_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: "2025-01-01",
          max: "2025-01-05",
          default: "2025-02-01",
        });
      },
      "controls[0].default:",
    ],
    [
      "a time step that does not divide a day",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].stepMinutes = 7;
      },
      "controls[0].stepMinutes:",
    ],
    [
      "a time step that is not a whole number",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].stepMinutes = 0.5;
      },
      "controls[0].stepMinutes:",
    ],
    [
      "a time bound that is not a slot",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].min = "2000-06-01T00:00:00Z";
      },
      "controls[0].min:",
    ],
    [
      "a fixed time bound off the step",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].min = "2000-06-01t0015";
      },
      "controls[0].min:",
    ],
    [
      "a relative time that is negative",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].max = { minutesAgo: -30 };
      },
      "controls[0].max:",
    ],
    [
      "a relative time in days",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].default = { daysAgo: 1 };
      },
      "controls[0].default:",
    ],
    [
      "a relative time range that is backwards",
      SAMPLE_TIME_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: { minutesAgo: 60 },
          max: { minutesAgo: 120 },
          default: { minutesAgo: 120 },
        });
      },
      "controls[0]: min is after max",
    ],
    [
      "a relative first time with a fixed newest time",
      SAMPLE_TIME_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: { minutesAgo: 600 },
          max: "2026-01-01t0000",
          default: "2026-01-01t0000",
        });
      },
      "controls[0]: min would pass max",
    ],
    [
      "a relative time over a hundred years",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[0].default = { minutesAgo: 1e15 };
      },
      "controls[0].default:",
    ],
    [
      "a fixed time range that is backwards",
      SAMPLE_TIME_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: "2025-01-01t1200",
          max: "2025-01-01t1130",
          default: "2025-01-01t1130",
        });
      },
      "controls[0]: min is after max",
    ],
    [
      "a fixed time default outside a fixed range",
      SAMPLE_TIME_LAYER,
      (d) => {
        Object.assign((d.controls as Json[])[0], {
          min: "2025-01-01t0000",
          max: "2025-01-02t0000",
          default: "2025-01-03t0000",
        });
      },
      "controls[0].default:",
    ],
    [
      "a condition on a date and time control",
      SAMPLE_TIME_LAYER,
      (d) => {
        (d.controls as Json[])[1].enabledWhen = {
          control: "time",
          in: ["2025-01-01t0000"],
        };
      },
      "controls[1].enabledWhen:",
    ],
    [
      "an opacity outside 0.1 to 1",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.controls as Json[])[1].default = 0;
      },
      "controls[1].default:",
    ],
    [
      "a variable list that is not a list",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.variables = {};
      },
      "variables:",
    ],
    [
      "a variable that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.variables = [1];
      },
      "variables[0]:",
    ],
    [
      "a variable named like a control",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.variables as Json[])[0].id = "window";
      },
      "variables[0].id:",
    ],
    [
      "a variable from an unknown control",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.variables as Json[])[0].from = ["nope"];
      },
      "variables[0].from:",
    ],
    [
      "a variable from a date control",
      SAMPLE_TILE_LAYER,
      (d) => {
        d.variables = [{ id: "v", from: ["date"], table: {} }];
      },
      "variables[0].from:",
    ],
    [
      "a variable table missing a combination",
      SAMPLE_FEED_LAYER,
      (d) => {
        delete ((d.variables as Json[])[0].table as Json)["day|true"];
      },
      "variables[0].table: no value for day|true",
    ],
    [
      "a variable table with an empty value",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.variables as Json[])[0].table as Json)["day|true"] = "";
      },
      "variables[0].table: no value for day|true",
    ],
    [
      "a source that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.source = "x";
      },
      "source:",
    ],
    [
      "an unknown source kind",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).kind = "stream";
      },
      "source.kind:",
    ],
    [
      "a feed URL that is not https",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).url = "http://sample.test/{feed}";
      },
      "source.url:",
    ],
    [
      "a feed URL variable with no control",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).url = "https://sample.test/{region}";
      },
      "source.url: {region}",
    ],
    [
      "a feed URL with an engine placeholder",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).url = "https://sample.test/{z}";
      },
      "source.url: {z}",
    ],
    [
      "an unregistered decoder",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).decoder = "csv";
      },
      "source.decoder:",
    ],
    [
      "fields with no title",
      SAMPLE_FEED_LAYER,
      (d) => {
        delete ((d.source as Json).fields as Json).title;
      },
      "source.fields.title:",
    ],
    [
      "fields that are not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).fields = [];
      },
      "source.fields:",
    ],
    [
      "a field path that is empty",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.source as Json).fields as Json).value = "";
      },
      "source.fields.value:",
    ],
    [
      "a filter on an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).filter = { field: "nope", in: ["a"] };
      },
      "source.filter:",
    ],
    [
      "a filter with no values",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).filter = { field: "kind", in: [] };
      },
      "source.filter:",
    ],
    [
      "a cache time that is negative",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).cacheSeconds = -1;
      },
      "source.cacheSeconds:",
    ],
    [
      "a cache time over an hour",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.source as Json).cacheSeconds = 7200;
      },
      "source.cacheSeconds:",
    ],
    [
      "a tile URL that is not https",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).tiles = "http://t.test/{z}/{x}/{y}";
      },
      "source.tiles:",
    ],
    [
      "a tile URL variable with no control",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).tiles = "https://t.test/{layer}/{z}/{x}/{y}";
      },
      "source.tiles: {layer}",
    ],
    [
      "a tile size that is not 256 or 512",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).tileSize = 300;
      },
      "source.tileSize:",
    ],
    [
      "a max zoom out of range",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).maxZoom = 30;
      },
      "source.maxZoom:",
    ],
    [
      "bounds that are not four numbers",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -60, 180];
      },
      "source.bounds:",
    ],
    [
      "bounds that are not a list",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = "world";
      },
      "source.bounds:",
    ],
    [
      "bounds with a longitude out of range",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-181, -60, 180, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds with a latitude out of range",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -91, 180, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds whose west is not west of east",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [10, -60, 10, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds whose south is not south of north",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, 85, 180, -60];
      },
      "source.bounds:",
    ],
    [
      "bounds that cross the antimeridian, which the engine does not draw",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [170, -60, -170, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds whose south equals north",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, 10, 180, 10];
      },
      "source.bounds:",
    ],
    [
      "bounds with an east longitude out of range",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -60, 181, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds with a north latitude out of range",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -60, 180, 91];
      },
      "source.bounds:",
    ],
    [
      "bounds with five numbers",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -60, 180, 85, 0];
      },
      "source.bounds:",
    ],
    [
      "bounds with a number written as text",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = ["-180", -60, 180, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds with a number that is not finite",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [-180, -60, Number.POSITIVE_INFINITY, 85];
      },
      "source.bounds:",
    ],
    [
      "bounds with a number that is not a number",
      SAMPLE_TILE_LAYER,
      (d) => {
        (d.source as Json).bounds = [Number.NaN, -60, 180, 85];
      },
      "source.bounds:",
    ],
    [
      "a tile legend with an unknown color",
      SAMPLE_TILE_LAYER,
      (d) => {
        d.legend = [{ label: "A", color: "pink" }];
      },
      "legend[0].color:",
    ],
    [
      "a tile legend entry with a color that is not a name",
      SAMPLE_TILE_LAYER,
      (d) => {
        d.legend = [{ label: "A", color: 5 }];
      },
      "legend[0].color:",
    ],
    [
      "a tile legend entry with no label",
      SAMPLE_TILE_LAYER,
      (d) => {
        d.legend = [{ label: "", color: "blue" }];
      },
      "legend[0].label:",
    ],
    [
      "a tile legend that is not a list",
      SAMPLE_TILE_LAYER,
      (d) => {
        d.legend = "blue";
      },
      "legend:",
    ],
    [
      "a feed with no style",
      SAMPLE_FEED_LAYER,
      (d) => {
        delete d.style;
      },
      "style:",
    ],
    [
      "an unknown color rule",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.style as Json).color = { kind: "gradient" };
      },
      "style.color.kind:",
    ],
    [
      "a step color on an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).color as Json).field = "nope";
      },
      "style.color.field:",
    ],
    [
      "steps out of order",
      SAMPLE_FEED_LAYER,
      (d) => {
        (((d.style as Json).color as Json).steps as Json[])[1].min = -5;
      },
      "style.color.steps:",
    ],
    [
      "a step with an unknown color",
      SAMPLE_FEED_LAYER,
      (d) => {
        (((d.style as Json).color as Json).steps as Json[])[0].color = "pink";
      },
      "style.color.steps[0].color:",
    ],
    [
      "a step with no label",
      SAMPLE_FEED_LAYER,
      (d) => {
        (((d.style as Json).color as Json).steps as Json[])[0].label = "";
      },
      "style.color.steps[0].label:",
    ],
    [
      "a step color from the categorical palette",
      SAMPLE_FEED_LAYER,
      (d) => {
        (((d.style as Json).color as Json).steps as Json[])[0].color = "orange";
      },
      "style.color.steps[0].color: use an ordinal color",
    ],
    [
      "no steps",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).color as Json).steps = [];
      },
      "style.color.steps:",
    ],
    [
      "a category with an unknown color",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[0].color =
          "pink";
      },
      "style.color.categories[0].color:",
    ],
    [
      "a category with an ordinal color",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[0].color =
          "ordinal-1";
      },
      "style.color.categories[0].color: use a categorical color",
    ],
    [
      "a category with an unknown shape",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[0].shape =
          "star";
      },
      "style.color.categories[0].shape:",
    ],
    [
      "duplicate categories",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[1].value =
          "Green";
      },
      "style.color.categories[1].value: duplicate",
    ],
    [
      "a category with no label",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[1].label = "";
      },
      "style.color.categories[1].label:",
    ],
    [
      "no categories",
      SAMPLE_ALERT_LAYER,
      (d) => {
        ((d.style as Json).color as Json).categories = [];
      },
      "style.color.categories:",
    ],
    [
      "two categories sharing a color",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (((d.style as Json).color as Json).categories as Json[])[1].color =
          "bluish-green";
      },
      "style.color.categories[1].color: duplicate",
    ],
    [
      "an other entry with an unknown color",
      SAMPLE_ALERT_LAYER,
      (d) => {
        ((d.style as Json).color as Json).other = {
          label: "Other",
          color: "pink",
        };
      },
      "style.color.other:",
    ],
    [
      "a fixed color with no label",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.style as Json).color = { kind: "fixed", color: "blue", label: "" };
      },
      "style.color.label:",
    ],
    [
      "a fixed color that is unknown",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.style as Json).color = {
          kind: "fixed",
          color: "pink",
          label: "A",
        };
      },
      "style.color.color:",
    ],
    [
      "an unknown style shape",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.style as Json).shape = "star";
      },
      "style.shape:",
    ],
    [
      "size stops on an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).size as Json).field = "nope";
      },
      "style.size.field:",
    ],
    [
      "size stops out of order",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).size as Json).stops = [
          [3, 4],
          [0, 7],
        ];
        ((d.style as Json).size as Json).labels = ["a", "b"];
      },
      "style.size.stops:",
    ],
    [
      "a size radius out of range",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).size as Json).stops = [[0, 40]];
        ((d.style as Json).size as Json).labels = ["a"];
      },
      "style.size.stops:",
    ],
    [
      "size labels that do not match the stops",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.style as Json).size as Json).labels = ["a"];
      },
      "style.size.labels:",
    ],
    [
      "a size rule that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.style as Json).size = 3;
      },
      "style.size:",
    ],
    [
      "color categories with no shape, size or words on the card",
      SAMPLE_ALERT_LAYER,
      (d) => {
        for (const category of ((d.style as Json).color as Json)
          .categories as Json[]) {
          delete category.shape;
        }
        d.card = { title: "{title}", lines: ["{severity}"] };
      },
      "style.color: color must not be the only signal",
    ],
    [
      "color steps with no size or words on the card",
      SAMPLE_FEED_LAYER,
      (d) => {
        delete (d.style as Json).size;
        d.card = { title: "{title}", lines: ["{depth|km} deep"] };
      },
      "style.color: color must not be the only signal",
    ],
    [
      "a card with no title",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.card as Json).title = "";
      },
      "card.title:",
    ],
    [
      "a card template with an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.card as Json).lines = ["{nope}"];
      },
      "card.lines[0]: {nope}",
    ],
    [
      "a card template with an unknown formatter",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.card as Json).lines = ["{value|money}"];
      },
      "card.lines[0]: formatter money",
    ],
    [
      "card lines that are not a list",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.card as Json).lines = "x";
      },
      "card.lines:",
    ],
    [
      "a card link to an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.card as Json).link = { field: "nope", label: "Open" };
      },
      "card.link:",
    ],
    [
      "a card that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.card = 1;
      },
      "card:",
    ],
    [
      "a list that is not an object",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.list = 1;
      },
      "list:",
    ],
    [
      "a list template with an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.list as Json).secondary = "{nope}";
      },
      "list.secondary: {nope}",
    ],
    [
      "a list with no sorts",
      SAMPLE_FEED_LAYER,
      (d) => {
        (d.list as Json).sorts = [];
      },
      "list.sorts:",
    ],
    [
      "a sort on an unknown field",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.list as Json).sorts as Json[])[0].field = "nope";
      },
      "list.sorts[0].field:",
    ],
    [
      "a sort with a bad direction",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.list as Json).sorts as Json[])[0].direction = "up";
      },
      "list.sorts[0].direction:",
    ],
    [
      "duplicate sort ids",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.list as Json).sorts as Json[])[1].id = "newest";
      },
      "list.sorts[1].id: duplicate",
    ],
    [
      "a sort with no label",
      SAMPLE_FEED_LAYER,
      (d) => {
        ((d.list as Json).sorts as Json[])[0].label = "";
      },
      "list.sorts[0].label:",
    ],
    [
      "no empty text",
      SAMPLE_FEED_LAYER,
      (d) => {
        d.emptyText = "";
      },
      "emptyText:",
    ],
    [
      "a detail that is not an object",
      SAMPLE_ALERT_LAYER,
      (d) => {
        d.detail = "x";
      },
      "detail:",
    ],
    [
      "a detail URL field that does not exist",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).urlField = "nope";
      },
      "detail.urlField:",
    ],
    [
      "a detail origin that is not an https origin",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).origins = ["https://alerts.test/path"];
      },
      "detail.origins[0]:",
    ],
    [
      "a detail with no origins",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).origins = [];
      },
      "detail.origins:",
    ],
    [
      "a detail with an unregistered decoder",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).decoder = "kml";
      },
      "detail.decoder:",
    ],
    [
      "a detail with an unknown color",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).color = "pink";
      },
      "detail.color:",
    ],
    [
      "a detail with no label",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).label = "";
      },
      "detail.label:",
    ],
    [
      "a detail with no data cost",
      SAMPLE_ALERT_LAYER,
      (d) => {
        (d.detail as Json).dataCost = "";
      },
      "detail.dataCost:",
    ],
  ];

  it.each(cases)("reports %s", (_name, base, change, expected) => {
    const definition = copy(base);
    change(definition);
    const found = problems(definition);
    expect(found.some((problem) => problem.startsWith(expected))).toBe(true);
  });

  it("accepts color categories without shapes when the card names the category", () => {
    const definition = copy(SAMPLE_ALERT_LAYER);
    for (const category of ((definition.style as Json).color as Json)
      .categories as Json[]) {
      delete category.shape;
    }
    expect(problems(definition)).toEqual([]);
  });

  it("accepts color steps without sizes when the card names the value", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    delete (definition.style as Json).size;
    expect(problems(definition)).toEqual([]);
  });
});

describe("assertValidDefinitions", () => {
  it("returns the definitions when every one is valid", () => {
    expect(assertValidDefinitions(SAMPLE_LAYERS, options)).toBe(SAMPLE_LAYERS);
  });

  it("throws with every problem, naming each layer", () => {
    expect(() =>
      assertValidDefinitions(
        [
          { ...SAMPLE_FEED_LAYER, name: "" },
          { ...SAMPLE_TILE_LAYER, group: "" },
        ],
        options,
      ),
    ).toThrow(/sample-points: name:.*\n.*sample-imagery: group:/s);
  });

  it("throws on two layers with the same id", () => {
    expect(() =>
      assertValidDefinitions([SAMPLE_FEED_LAYER, SAMPLE_FEED_LAYER], options),
    ).toThrow(/sample-points: id: duplicate/);
  });
});

describe("saveFeatures", () => {
  it("accepts true and false on a feed or a query layer", () => {
    for (const layer of [SAMPLE_FEED_LAYER, SAMPLE_QUERY_LAYER]) {
      for (const value of [true, false]) {
        const definition = copy(layer);
        definition.saveFeatures = value;
        expect(problems(definition)).toEqual([]);
      }
    }
  });

  it.each([["yes"], [1], [null], [{}]])(
    "rejects %j, which is not a boolean",
    (value) => {
      const definition = copy(SAMPLE_FEED_LAYER);
      definition.saveFeatures = value;
      expect(problems(definition)).toEqual([
        "saveFeatures: must be true or false",
      ]);
    },
  );

  it("rejects it set to true on a layer that has no features to save", () => {
    for (const layer of [
      SAMPLE_TILE_LAYER,
      SAMPLE_VECTOR_LAYER,
      SAMPLE_HEATMAP_LAYER,
      SAMPLE_IDENTIFY_LAYER,
    ]) {
      const definition = copy(layer);
      definition.saveFeatures = true;
      expect(problems(definition)).toEqual([
        "saveFeatures: only a feed or query layer of features can be saved",
      ]);
    }
  });

  it("allows false on any layer, since that says nothing is saved", () => {
    const definition = copy(SAMPLE_TILE_LAYER);
    definition.saveFeatures = false;
    expect(problems(definition)).toEqual([]);
  });
});

describe("the placeholders the adapter declares", () => {
  function tileProblems(
    tiles: string,
    urlPlaceholders: readonly string[],
    mutate: (definition: Json) => void = () => {},
  ): string[] {
    const definition = copy(SAMPLE_TILE_LAYER);
    (definition.source as Json).tiles = tiles;
    mutate(definition);
    return validateLayerDefinition(definition, { ...options, urlPlaceholders });
  }

  it("lets a tile URL use a name the adapter declares, and no other", () => {
    const url = "https://t.test/{z}/{x}/{y}/{tint}";
    expect(tileProblems(url, ["z", "x", "y", "tint"])).toEqual([]);
    expect(tileProblems(url, ["z", "x", "y"])).toEqual([
      "source.tiles: {tint} has no control or variable",
    ]);
  });

  it("holds no placeholder of its own when the adapter declares none", () => {
    expect(tileProblems("https://t.test/{z}", [])).toEqual([
      "source.tiles: {z} has no control or variable",
    ]);
  });

  it("refuses a control whose id is a name the adapter fills, which would shadow the engine's", () => {
    const refused = tileProblems("https://t.test/{z}", ["z"], (definition) => {
      (definition.controls as Json[]).push({
        kind: "switch",
        id: "z",
        label: "Zoom",
        default: false,
      });
    });
    expect(refused).toEqual([
      "source.tiles: {z} is filled by the map adapter, so no control or variable may use that id",
    ]);
  });

  it("refuses the adapter's name in a feed URL, where the engine fills nothing", () => {
    const definition = copy(SAMPLE_FEED_LAYER);
    (definition.source as Json).url = "https://sample.test/{tint}";
    expect(
      validateLayerDefinition(definition, {
        ...options,
        urlPlaceholders: ["tint"],
      }),
    ).toEqual(["source.url: {tint} has no control or variable"]);
  });
});
