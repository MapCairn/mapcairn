// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapTool } from "./tools";

/**
 * Whether the I key has anything to ask: the page gave layers and the Map
 * options tool, without which the interface lists none.
 */
export function asksLayers(
  tools: ReadonlySet<MapTool>,
  hasLayers: boolean,
): boolean {
  return hasLayers && tools.has("map-options");
}

/**
 * The optional keys a mounted map has, which the hidden instructions and Help
 * list. Identify is wired when there are layers to ask, drawing only with the
 * draw tool, and the pin only with Map options, where the pin is cleared.
 */
export function mountedShortcuts(
  tools: ReadonlySet<MapTool>,
  hasLayers: boolean,
) {
  return {
    pin: tools.has("map-options"),
    identify: asksLayers(tools, hasLayers),
    drawing: tools.has("draw"),
  } as const;
}
