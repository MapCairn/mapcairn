// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapTool } from "../../element/tools";

/** The tools whose buttons the bar draws besides Commands, in the bar's order. */
export const BAR_TOOLS = ["layers", "directions", "draw", "settings"] as const;

/** Whether the map names a tool the bar draws a button for, apart from Commands. */
export function hasBarTools(tools: ReadonlySet<MapTool>): boolean {
  return BAR_TOOLS.some((tool) => tools.has(tool));
}

/** Whether the search pill draws the Commands button: the map has both tools. */
export function commandsInPill(tools: ReadonlySet<MapTool>): boolean {
  return tools.has("search") && tools.has("commands");
}

/**
 * Whether the bar draws the Commands button. It does when the map names the
 * tool and either has no search pill to hold it, or has other tools in the bar
 * (a bar of only Commands would be empty at the widths the pill's button is
 * shown). The live chrome and the server skeleton both ask this, so they draw
 * the same bar.
 */
export function commandsInBar(tools: ReadonlySet<MapTool>): boolean {
  return tools.has("commands") && (!tools.has("search") || hasBarTools(tools));
}
