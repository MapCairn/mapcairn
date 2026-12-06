// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Services } from "@mapcairn/core";
import { MountMapError } from "./MountMapError";

/**
 * The optional tools a page can add to the map: `"search"` (a search box,
 * which needs `services.search`), `"layers"` (the sheet with the layers when
 * `layers` is given, the basemaps, a pin and saving the map as an image),
 * `"directions"` (routes and travel-time areas, which needs
 * `services.routing`), `"draw"` (drawing and measuring shapes, which needs no
 * provider), `"locate"` (Locate me, which needs `services.location`) and
 * `"settings"`. `"commands"` adds the Commands button and its keyboard
 * shortcut, which open the command palette, and needs no provider. Zoom, the
 * compass, the credits and the scale are always there.
 *
 * `"map-options"` and `"measure"` are the names the tools had before. Each
 * still works for now and warns: `"map-options"` is read as `"layers"` and
 * `"measure"` as `"draw"`, which measures. Both are removed in the release
 * after the one that deprecates them.
 */
export type MapTool =
  | "search"
  | "layers"
  | "directions"
  | "draw"
  | "locate"
  | "settings"
  | "commands"
  | "map-options"
  | "measure";

/** Every {@link MapTool} that is not deprecated, in the order the interface lists them. */
export const MAP_TOOLS: readonly MapTool[] = [
  "search",
  "layers",
  "directions",
  "draw",
  "locate",
  "settings",
  "commands",
];

/** What each deprecated tool name is read as. */
const READ_AS: Readonly<Partial<Record<MapTool, MapTool>>> = {
  "map-options": "layers",
  measure: "draw",
};

/** How the warning says what a deprecated tool now is. */
const NOW: Readonly<Partial<Record<MapTool, string>>> = {
  "map-options": 'is now called "layers"',
  measure: "now shows Draw, which also measures",
};

/** The provider a tool cannot work without, as the page names it and as a person reads it. */
interface ProviderNeed {
  readonly service: keyof Services;
  readonly noun: string;
}

const PROVIDER_NEEDS: Readonly<Partial<Record<MapTool, ProviderNeed>>> = {
  search: { service: "search", noun: "search" },
  directions: { service: "routing", noun: "routing" },
  locate: { service: "location", noun: "location" },
};

function invalid(message: string): never {
  throw new MountMapError("invalid-option", message);
}

function isTool(name: unknown): name is MapTool {
  return (
    MAP_TOOLS.includes(name as MapTool) ||
    (typeof name === "string" && Object.hasOwn(READ_AS, name))
  );
}

function assertToolsNamed(tools: unknown): asserts tools is readonly unknown[] {
  if (!Array.isArray(tools)) {
    invalid(
      'tools must be a list of tool names, for example ["draw", "settings"].',
    );
  }
  for (const name of tools) {
    if (!isTool(name)) {
      const known = MAP_TOOLS.map((tool) => `"${tool}"`).join(", ");
      invalid(`tools: "${String(name)}" is not a tool. Use any of: ${known}.`);
    }
  }
}

/**
 * The tools as the rest of the map reads them: a deprecated name is replaced by
 * the tool it is now, so nothing else sees an old name, and a tool named by both
 * spellings is one. A name given twice must be dropped by the caller first, so
 * each deprecated name warns once each time the map is drawn.
 */
function withoutDeprecatedNames(
  tools: ReadonlySet<MapTool>,
): ReadonlySet<MapTool> {
  const current = new Set<MapTool>();
  for (const tool of tools) {
    const now = READ_AS[tool];
    if (now === undefined) {
      current.add(tool);
    } else {
      console.warn(
        `tools: "${tool}" ${NOW[tool]}. Use "${now}" in tools; the old name will be removed in a later release.`,
      );
      current.add(now);
    }
  }
  return current;
}

/**
 * The tools that can work with what the page gave. A tool whose provider is
 * missing is left out with one warning that names the fix, instead of
 * throwing, so a framework that sets the providers after the map connects is
 * never stuck.
 */
function withProviders(
  tools: ReadonlySet<MapTool>,
  provided: Partial<Services>,
): ReadonlySet<MapTool> {
  const working = new Set(tools);
  for (const tool of tools) {
    const need = PROVIDER_NEEDS[tool];
    if (need !== undefined && provided[need.service] === undefined) {
      working.delete(tool);
      console.warn(
        `tools: "${tool}" needs a ${need.noun} provider, so it is not shown. Pass services.${need.service}, or remove "${tool}" from tools.`,
      );
    }
  }
  return working;
}

/**
 * Checks the `tools` option and returns the tools to compose, none when it is
 * left out.
 *
 * @throws MountMapError naming the fix for a tools value that is not a list of
 *   tool names. A tool whose provider is missing is not an error: it is left
 *   out, with a warning.
 */
export function validateTools(
  tools: unknown,
  provided: Partial<Services>,
): ReadonlySet<MapTool> {
  if (tools === undefined) {
    return new Set();
  }
  assertToolsNamed(tools);
  return withProviders(
    withoutDeprecatedNames(new Set(tools as readonly MapTool[])),
    provided,
  );
}
