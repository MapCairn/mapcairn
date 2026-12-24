// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { SAMPLE_AREA_LAYER, SAMPLE_LINE_LAYER } from "../fakes/layerFixtures";
import { createDecoderRegistry } from "./decoders";
import { createFormatterRegistry } from "./formatters";
import { validateLayerDefinition } from "./validate";

const options = {
  decoders: createDecoderRegistry(),
  urlPlaceholders: ["z", "x", "y"],
  formatters: createFormatterRegistry(),
};

type Json = Record<string, unknown>;

function copy<T>(value: T): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

/** Applies a change to a copy of the sample area layer's style. */
function areaWith(change: (style: Json) => void): string[] {
  const definition = copy(SAMPLE_AREA_LAYER);
  change(definition.style as Json);
  return validateLayerDefinition(definition, options);
}

function lineWith(change: (style: Json) => void): string[] {
  const definition = copy(SAMPLE_LINE_LAYER);
  change(definition.style as Json);
  return validateLayerDefinition(definition, options);
}

describe("validating a shape style", () => {
  it("accepts the sample area and line layers", () => {
    expect(validateLayerDefinition(SAMPLE_AREA_LAYER, options)).toEqual([]);
    expect(validateLayerDefinition(SAMPLE_LINE_LAYER, options)).toEqual([]);
  });

  const cases: [string, (style: Json) => void, string][] = [
    [
      "an unknown geometry",
      (s) => {
        s.geometry = "blob";
      },
      "style.geometry:",
    ],
    [
      "a fill opacity out of range",
      (s) => {
        s.fillOpacity = 0;
      },
      "style.fillOpacity:",
    ],
    [
      "a width out of range",
      (s) => {
        s.width = 40;
      },
      "style.width:",
    ],
    [
      "an unknown dash",
      (s) => {
        s.dash = "wavy";
      },
      "style.dash:",
    ],
    [
      "a label that is not a template",
      (s) => {
        s.label = { template: "" };
      },
      "style.label.template:",
    ],
    [
      "a label naming a field that does not exist",
      (s) => {
        s.label = { template: "{nothing}" };
      },
      "style.label.template: {nothing} is not a field",
    ],
    [
      "a label with an unregistered formatter",
      (s) => {
        s.label = { template: "{title|shout}" };
      },
      "style.label.template: formatter shout is not registered",
    ],
    [
      "a label zoom out of range",
      (s) => {
        s.label = { template: "{title}", minZoom: 40 };
      },
      "style.label.minZoom:",
    ],
    [
      "an unknown color kind",
      (s) => {
        s.color = { kind: "magic" };
      },
      "style.color.kind:",
    ],
    [
      "an interval style over a field that does not exist",
      (s) => {
        (s.color as Json).field = "missing";
      },
      "style.color.field:",
    ],
    [
      "an interval range that is not ascending",
      (s) => {
        (s.color as Json).max = -5;
      },
      "style.color: min must be below max",
    ],
    [
      "a ramp that is too short",
      (s) => {
        s.color = { ...(s.color as Json), ramp: ["ordinal-1"] };
      },
      "style.color.ramp:",
    ],
    [
      "a ramp of categorical colors",
      (s) => {
        (s.color as Json).ramp = ["orange", "blue", "yellow"];
      },
      "style.color.ramp[0]:",
    ],
    [
      "interval patterns that do not match the ramp",
      (s) => {
        (s.color as Json).patterns = ["dots"];
      },
      "style.color.patterns:",
    ],
    [
      "an unknown interval pattern",
      (s) => {
        (s.color as Json).patterns = ["solid", "dots", "plaid"];
      },
      "style.color.patterns[2]:",
    ],
    [
      "an interval unit that is not text",
      (s) => {
        (s.color as Json).unit = 4;
      },
      "style.color.unit:",
    ],
    [
      "a class with color as the only signal",
      (s) => {
        delete (s.color as Json).patterns;
        delete s.label;
      },
      "style.color: color must not be the only signal",
    ],
    [
      "a label that does not name the field",
      (s) => {
        delete (s.color as Json).patterns;
      },
      "style.color: color must not be the only signal",
    ],
  ];

  it.each(cases)("rejects %s", (_name, change, expected) => {
    expect(areaWith(change).some((line) => line.startsWith(expected))).toBe(
      true,
    );
  });

  it("accepts a label that names the field as the second signal", () => {
    expect(
      areaWith((s) => {
        delete (s.color as Json).patterns;
        s.label = { template: "{title}: {density|number}" };
      }),
    ).toEqual([]);
  });

  it("accepts distinct widths or dashes as the second signal", () => {
    expect(
      areaWith((s) => {
        delete (s.color as Json).patterns;
        delete s.label;
        (s.color as Json).widths = [1, 2, 4];
      }),
    ).toEqual([]);
    expect(
      areaWith((s) => {
        delete (s.color as Json).patterns;
        delete s.label;
        (s.color as Json).dashes = ["solid", "dashed", "dotted"];
      }),
    ).toEqual([]);
  });

  it("does not ask a single fixed class for a second signal", () => {
    expect(
      areaWith((s) => {
        s.color = { kind: "fixed", color: "blue", label: "Area" };
        delete s.label;
      }),
    ).toEqual([]);
  });

  it("rejects a pattern on a line style", () => {
    expect(
      lineWith((s) => {
        const color = s.color as { categories: Json[] };
        (color.categories[0] as Json).pattern = "dots";
      }).some((line) => line.includes("pattern")),
    ).toBe(true);
  });

  const categoryCases: [string, (color: Json) => void, string][] = [
    [
      "a missing field",
      (c) => {
        c.field = "nothing";
      },
      "style.color.field:",
    ],
    [
      "no categories",
      (c) => {
        c.categories = [];
      },
      "style.color.categories:",
    ],
    [
      "an ordinal color for a category",
      (c) => {
        ((c.categories as Json[])[0] as Json).color = "ordinal-1";
      },
      "style.color.categories[0].color:",
    ],
    [
      "a category with no words",
      (c) => {
        ((c.categories as Json[])[0] as Json).label = "";
      },
      "style.color.categories[0].label:",
    ],
    [
      "a duplicate category value",
      (c) => {
        ((c.categories as Json[])[1] as Json).value = "main";
      },
      "style.color.categories[1].value:",
    ],
    [
      "a bad width",
      (c) => {
        ((c.categories as Json[])[0] as Json).width = 0;
      },
      "style.color.categories[0].width:",
    ],
    [
      "a bad dash",
      (c) => {
        ((c.categories as Json[])[0] as Json).dash = "wavy";
      },
      "style.color.categories[0].dash:",
    ],
    ...[true, Number.NaN, null, {}].map(
      (value): [string, (c: Json) => void, string] => [
        `a category whose value is ${JSON.stringify(value)}`,
        (c) => {
          ((c.categories as Json[])[0] as Json).value = value;
        },
        "style.color.categories[0].value: must be",
      ],
    ),
    [
      "a category with no value",
      (c) => {
        delete ((c.categories as Json[])[0] as Json).value;
      },
      "style.color.categories[0].value: must be",
    ],
    [
      "no other class",
      (c) => {
        c.other = {};
      },
      "style.color.other:",
    ],
    [
      "all classes alike",
      (c) => {
        for (const category of c.categories as Json[]) {
          delete category.width;
          delete category.dash;
        }
        c.other = { label: "Other route", color: "orange" };
      },
      "style.color: color must not be the only signal",
    ],
  ];

  it.each(categoryCases)(
    "rejects a category line style with %s",
    (_name, change, expected) => {
      expect(
        lineWith((s) => change(s.color as Json)).some((line) =>
          line.startsWith(expected),
        ),
      ).toBe(true);
    },
  );

  const stepCases: [string, (color: Json) => void, string][] = [
    [
      "descending minimums",
      (c) => {
        (c.steps as Json[]).reverse();
      },
      "style.color.steps: minimums must be ascending numbers",
    ],
    [
      "a categorical color for a step",
      (c) => {
        ((c.steps as Json[])[0] as Json).color = "orange";
      },
      "style.color.steps[0].color:",
    ],
    [
      "no steps",
      (c) => {
        c.steps = [];
      },
      "style.color.steps:",
    ],
    [
      "a missing field",
      (c) => {
        c.field = "nothing";
      },
      "style.color.field:",
    ],
  ];

  it.each(stepCases)(
    "rejects a step style with %s",
    (_name, change, expected) => {
      expect(
        areaWith((s) => {
          s.color = {
            kind: "steps",
            field: "density",
            steps: [
              { min: 0, label: "Low", color: "ordinal-1", pattern: "solid" },
              { min: 10, label: "High", color: "ordinal-5", pattern: "dots" },
            ],
          };
          change(s.color as Json);
        }).some((line) => line.startsWith(expected)),
      ).toBe(true);
    },
  );

  it("accepts steps whose patterns differ", () => {
    expect(
      areaWith((s) => {
        s.color = {
          kind: "steps",
          field: "density",
          steps: [
            { min: 0, label: "Low", color: "ordinal-1" },
            { min: 10, label: "High", color: "ordinal-5", pattern: "dots" },
          ],
        };
        delete s.label;
      }),
    ).toEqual([]);
  });

  it("rejects a fixed style with a bad color or no words", () => {
    const found = areaWith((s) => {
      s.color = { kind: "fixed", color: "mauve", label: "" };
    });
    expect(found.some((line) => line.startsWith("style.color.color:"))).toBe(
      true,
    );
    expect(found.some((line) => line.startsWith("style.color.label:"))).toBe(
      true,
    );
  });
});
