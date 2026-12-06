// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { warnOfOptionsWithNowhereToShow } from "./optionWarnings";
import type { MapTool } from "./tools";
import type { MapCairnOptions } from "./types";

afterEach(() => {
  vi.restoreAllMocks();
});

function warnings(
  options: MapCairnOptions,
  tools: readonly MapTool[] = [],
): string[] {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  warnOfOptionsWithNowhereToShow(options, new Set(tools));
  return warn.mock.calls.map(([text]) => String(text));
}

const LAYER = { id: "x" } as never;

describe("the tour", () => {
  it("is warned of once, naming the option to remove", () => {
    expect(warnings({ tour: { steps: [] } as never })).toEqual([
      "tour: the first-visit tour is deprecated and will be removed in a later release. Remove tour.",
    ]);
  });

  it("says nothing when no tour is given", () => {
    expect(warnings({})).toEqual([]);
  });
});

describe("layers", () => {
  it("are warned of when given with no Layers tool, with the fix", () => {
    expect(warnings({ layers: [LAYER] })).toEqual([
      'layers: given, but "layers" is not in tools, so they are not shown. Add "layers" to tools, or remove layers.',
    ]);
  });

  it("are warned of when they are a function, which may return some", () => {
    expect(warnings({ layers: () => Promise.resolve([]) })).toHaveLength(1);
  });

  it("are not warned of when empty, or when the Layers tool is there", () => {
    expect(warnings({ layers: [] })).toEqual([]);
    expect(warnings({ layers: [LAYER] }, ["layers"])).toEqual([]);
  });
});

describe("what Settings shows", () => {
  it.each([
    [
      "languages",
      { languages: [{ tag: "af", label: "Afrikaans", messages: {} }] },
    ],
    ["privacyHref", { privacyHref: "/privacy" }],
    ["notes.privacy", { notes: { privacy: "We keep nothing." } }],
    ["about", { about: { heading: "About" } }],
  ] as const)(
    "is warned of for %s when Settings is not in tools",
    (name, options) => {
      expect(warnings(options as never)).toEqual([
        `${name}: given, but "settings" is not in tools, so there is nowhere to show it. Add "settings" to tools, or remove ${name}.`,
      ]);
    },
  );

  it("is not warned of when Settings is in tools, or when the option is empty", () => {
    expect(
      warnings(
        { languages: [{ tag: "af", label: "Afrikaans", messages: {} }] },
        ["settings"],
      ),
    ).toEqual([]);
    expect(warnings({ languages: [], privacyHref: "" })).toEqual([]);
  });

  it("gives one warning for each option that has nowhere to show", () => {
    expect(
      warnings({
        privacyHref: "/privacy",
        about: { heading: "About" } as never,
      }),
    ).toHaveLength(2);
  });
});
