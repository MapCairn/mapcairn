// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type PaletteShortcut,
  paletteKeyHelp,
} from "../palette/paletteShortcut";
import type { MapTool } from "./tools";

/**
 * Whether the I key has anything to ask: the page gave layers and the Map
 * options tool, without which the interface lists none.
 */
export function asksLayers(
  tools: ReadonlySet<MapTool>,
  hasLayers: boolean,
): boolean {
  return hasLayers && tools.has("layers");
}

/**
 * The optional keys a mounted map has, which the hidden instructions and Help
 * list. Identify is wired when there are layers to ask, drawing only with the
 * draw tool, the pin only with Map options, where the pin is cleared, and the
 * palette's key only with the commands tool.
 */
export function mountedShortcuts(
  tools: ReadonlySet<MapTool>,
  hasLayers: boolean,
  palette: PaletteShortcut,
) {
  return {
    pin: tools.has("layers"),
    identify: asksLayers(tools, hasLayers),
    drawing: tools.has("draw"),
    palette: tools.has("commands") ? paletteKeyHelp(palette) : undefined,
  } as const;
}
