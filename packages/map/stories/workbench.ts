// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the workbench shows, as a table the tests read: every tool the element
 * offers, and every panel and notice besides, with the scenarios its stories
 * draw. `Record<MapTool, ...>` ties it to the element's own list, so a tool
 * added there fails the type check here until it has a story.
 */
import type { MapTool } from "../src/element/tools";
import type { Scenario } from "./scenario";
import { DIRECTIONS_SCENARIOS } from "./scenarios/directions";
import { DRAW_SCENARIOS } from "./scenarios/draw";
import { KEY_SCENARIOS } from "./scenarios/key";
import { LAYERS_SCENARIOS } from "./scenarios/layers";
import { COMMANDS_SCENARIOS, LOCATE_SCENARIOS } from "./scenarios/locate";
import { NOTICE_SCENARIOS } from "./scenarios/notices";
import {
  CREDITS_SCENARIOS,
  PIN_SCENARIOS,
  SETTINGS_SCENARIOS,
  SHEET_SCENARIOS,
} from "./scenarios/panels";
import { SEARCH_SCENARIOS } from "./scenarios/search";

/** The scenarios one stories file draws, under the title the file gives them. */
export interface Surface {
  /** The title of the stories file, which is where the stories sit in the sidebar. */
  readonly title: string;
  /** The scenarios, named as the stories that draw them. */
  readonly scenarios: Readonly<Record<string, Scenario>>;
}

/** The panels and notices that are not a tool of their own. */
export type Panel = "pin" | "basemaps" | "key" | "credits" | "notices";

/** The stories of each tool the element offers. */
export const TOOL_SURFACES: Readonly<Record<MapTool, readonly Surface[]>> = {
  search: [{ title: "Tools/Search", scenarios: SEARCH_SCENARIOS }],
  layers: [{ title: "Panels/Layers", scenarios: LAYERS_SCENARIOS }],
  directions: [{ title: "Tools/Directions", scenarios: DIRECTIONS_SCENARIOS }],
  draw: [{ title: "Tools/Draw", scenarios: DRAW_SCENARIOS }],
  locate: [{ title: "Tools/Locate me", scenarios: LOCATE_SCENARIOS }],
  settings: [{ title: "Panels/Settings", scenarios: SETTINGS_SCENARIOS }],
  commands: [{ title: "Tools/Commands", scenarios: COMMANDS_SCENARIOS }],
};

/** The stories of each panel and notice that is not a tool. */
export const PANEL_SURFACES: Readonly<Record<Panel, readonly Surface[]>> = {
  pin: [{ title: "Panels/Pin card", scenarios: PIN_SCENARIOS }],
  basemaps: [
    {
      title: "Panels/Basemaps, export and shapes",
      scenarios: SHEET_SCENARIOS,
    },
  ],
  key: [{ title: "Panels/Map key", scenarios: KEY_SCENARIOS }],
  credits: [{ title: "Panels/Credits", scenarios: CREDITS_SCENARIOS }],
  notices: [
    { title: "Notices/Banners and failures", scenarios: NOTICE_SCENARIOS },
  ],
};

/** Every surface, tools first. */
export const SURFACES: readonly Surface[] = [
  ...Object.values(TOOL_SURFACES).flat(),
  ...Object.values(PANEL_SURFACES).flat(),
];
