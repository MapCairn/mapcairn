// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeRoutingProvider } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MountMapError } from "./MountMapError";
import { MAP_TOOLS, validateTools } from "./tools";
import { validateOptions } from "./validate";

const SEARCH = { search: () => Promise.resolve([]) } as never;
const LOCATION = { locate: () => Promise.resolve({}) } as never;

afterEach(() => {
  vi.restoreAllMocks();
});

function problem(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(MountMapError);
    expect((error as MountMapError).kind).toBe("invalid-option");
    return (error as MountMapError).message;
  }
  throw new Error("It did not throw.");
}

describe("validateTools", () => {
  it("names the seven tools, each after what it shows", () => {
    expect(MAP_TOOLS).toEqual([
      "search",
      "layers",
      "directions",
      "draw",
      "locate",
      "settings",
      "commands",
    ]);
  });

  it("keeps commands with no provider at all, and quietly", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(validateTools(["commands"], {}).has("commands")).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("reads map-options as layers, with one warning that names the fix", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = validateTools(["map-options"], {});
    expect([...tools]).toEqual(["layers"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'tools: "map-options" is now called "layers". Use "layers" in tools; the old name will be removed in a later release.',
    );
  });

  it("reads measure as draw, with one warning that names the fix", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = validateTools(["measure"], {});
    expect([...tools]).toEqual(["draw"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'tools: "measure" now shows Draw, which also measures. Use "draw" in tools; the old name will be removed in a later release.',
    );
  });

  it("gives one panel when both spellings are named, and warns for the old one only", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = validateTools(
      ["layers", "map-options", "draw", "measure"],
      {},
    );
    expect([...tools].sort()).toEqual(["draw", "layers"]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("names a deprecated tool once however often it is listed", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    validateTools(["measure", "measure"], {});
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("does not warn for the current names", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    validateTools(["layers", "draw"], {});
    expect(warn).not.toHaveBeenCalled();
  });

  it("keeps draw with no provider at all", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(validateTools(["draw"], {}).has("draw")).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("leaves out directions without a routing provider, with one warning that names the fix", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(validateTools(["directions"], {}).has("directions")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'tools: "directions" needs a routing provider, so it is not shown. Pass services.routing, or remove "directions" from tools.',
    );
  });

  it("keeps directions, quietly, with a routing provider", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const routing = new FakeRoutingProvider();
    expect(validateTools(["directions"], { routing }).has("directions")).toBe(
      true,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("offers none when left out, and when empty", () => {
    expect(validateTools(undefined, {}).size).toBe(0);
    expect(validateTools([], {}).size).toBe(0);
  });

  it("returns the tools named, once each", () => {
    const tools = validateTools(["draw", "settings", "draw", "layers"], {});
    expect([...tools].sort()).toEqual(["draw", "layers", "settings"]);
  });

  it("refuses a list that is not a list", () => {
    expect(problem(() => validateTools("search", {}))).toBe(
      'tools must be a list of tool names, for example ["draw", "settings"].',
    );
  });

  it("refuses an unknown name and lists the ones there are", () => {
    expect(problem(() => validateTools(["measures"], {}))).toBe(
      'tools: "measures" is not a tool. Use any of: "search", "layers", "directions", "draw", "locate", "settings", "commands".',
    );
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "refuses %s, a name every object has",
    (name) => {
      expect(problem(() => validateTools([name], {}))).toContain(
        `"${name}" is not a tool`,
      );
    },
  );

  it("refuses the names the tools had before they were merged", () => {
    expect(problem(() => validateTools(["basemaps"], {}))).toContain(
      '"basemaps" is not a tool',
    );
  });

  it("leaves out search without a provider, with one warning that names the fix", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(validateTools(["search"], {}).has("search")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'tools: "search" needs a search provider, so it is not shown. Pass services.search, or remove "search" from tools.',
    );
  });

  it("leaves out locate without a provider, with one warning that names the fix", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(validateTools(["locate"], {}).has("locate")).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      'tools: "locate" needs a location provider, so it is not shown. Pass services.location, or remove "locate" from tools.',
    );
  });

  it("warns, when options are validated, of one that has nowhere to show", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    validateOptions({ privacyHref: "/privacy", tools: ["draw"] });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("privacyHref");
  });

  it("warns, when options are validated, of the deprecated tour", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    validateOptions({
      tour: {
        version: 1,
        welcome: { heading: "h", text: "t", announcement: "a" },
        ending: { heading: "h", text: "t" },
        steps: [
          {
            id: "search",
            heading: "h",
            text: "t",
            advance: { kind: "surface", surface: "search" },
            target: "search",
          },
        ],
      },
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("tour: the first-visit tour");
  });

  it("warns again each time options are validated again", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const options = { privacyHref: "/privacy", tools: ["draw" as const] };
    validateOptions(options);
    validateOptions(options);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("keeps search and locate, quietly, with their providers", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tools = validateTools(["search", "locate"], {
      search: SEARCH,
      location: LOCATION,
    });
    expect([...tools].sort()).toEqual(["locate", "search"]);
    expect(warn).not.toHaveBeenCalled();
  });
});
