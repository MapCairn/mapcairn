// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapTool } from "./tools";

/**
 * The optional keys a mounted map has, which the hidden instructions and Help
 * list. It wires no identify, drawing only with the draw tool, and the pin only
 * with Map options, where the pin is cleared.
 */
export function mountedShortcuts(tools: ReadonlySet<MapTool>) {
  return {
    pin: tools.has("map-options"),
    identify: false,
    drawing: tools.has("draw"),
  } as const;
}
