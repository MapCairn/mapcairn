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
 * More tools may be added in a minor release, so a page that reads a tool
 * name handles one it does not know.
 */
export type MapTool =
  | "search"
  | "layers"
  | "directions"
  | "draw"
  | "locate"
  | "settings"
  | "commands";

/** Every {@link MapTool}, in the order the interface lists them. */
export const MAP_TOOLS: readonly MapTool[] = [
  "search",
  "layers",
  "directions",
  "draw",
  "locate",
  "settings",
  "commands",
];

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
  return MAP_TOOLS.includes(name as MapTool);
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
  return withProviders(new Set(tools as readonly MapTool[]), provided);
}
