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
import {
  DIRECTIONS_ERRORS,
  DIRECTIONS_SCENARIOS,
} from "./scenarios/directions";
import { DRAW_KINDS, DRAW_SCENARIOS } from "./scenarios/draw";
import { KEY_SCENARIOS } from "./scenarios/key";
import { CATALOGUE_STATES, LAYERS_SCENARIOS } from "./scenarios/layers";
import {
  COMMANDS_SCENARIOS,
  LOCATE_FAILURES,
  LOCATE_SCENARIOS,
} from "./scenarios/locate";
import { ENGINE_FAILURES, NOTICE_SCENARIOS } from "./scenarios/notices";
import {
  CREDITS_SCENARIOS,
  PIN_COPY_FAILURES,
  PIN_SCENARIOS,
  SETTINGS_SCENARIOS,
  SHEET_SCENARIOS,
} from "./scenarios/panels";
import { SEARCH_ERRORS, SEARCH_SCENARIOS } from "./scenarios/search";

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

/**
 * A list of states the scenario files keep apart from the stories, such as one
 * failure for each reason a provider gives. A state in it has a story, or a
 * reason it has none.
 */
export interface StateList {
  /** What the list holds, for a failure message. */
  readonly name: string;
  /** The states by key. A key with no scenario is one the fakes cannot drive. */
  readonly states: Readonly<Record<string, Scenario | undefined>>;
  /** Why a state has no story of its own, by key: it draws what another state draws, or the fakes cannot drive it. */
  readonly notShown: Readonly<Record<string, string>>;
}

/** The catalogue draws one view for every way it fails. */
const CATALOGUE_VIEW =
  "The catalogue's view does not read the reason, so it draws what Catalogue network error draws.";

/** Every list of states that the stories must cover. */
export const STATE_LISTS: readonly StateList[] = [
  { name: "SEARCH_ERRORS", states: SEARCH_ERRORS, notShown: {} },
  { name: "DIRECTIONS_ERRORS", states: DIRECTIONS_ERRORS, notShown: {} },
  { name: "LOCATE_FAILURES", states: LOCATE_FAILURES, notShown: {} },
  { name: "DRAW_KINDS", states: DRAW_KINDS, notShown: {} },
  { name: "PIN_COPY_FAILURES", states: PIN_COPY_FAILURES, notShown: {} },
  {
    name: "ENGINE_FAILURES",
    states: ENGINE_FAILURES,
    notShown: {
      "export-failed":
        "Drawn by Export failed in Panels/Basemaps, export and shapes.",
      "interface-load-failed":
        "Needs the module loader to fail, which the fakes do not drive.",
    },
  },
  {
    name: "CATALOGUE_STATES.failures",
    states: CATALOGUE_STATES.failures,
    notShown: {
      unauthorised: CATALOGUE_VIEW,
      "rate-limited": CATALOGUE_VIEW,
      server: CATALOGUE_VIEW,
    },
  },
  {
    name: "CATALOGUE_STATES.refreshes",
    states: CATALOGUE_STATES.refreshes,
    notShown: {
      idle: "A refresh that is not running draws what Offered draws.",
    },
  },
];

/**
 * What is wrong with a list, one line each: a state that no story draws and
 * that has no reason, a reason for a state that has a story or is not in the
 * list at all.
 */
export function unaccountedStates(
  list: StateList,
  surfaces: readonly Surface[] = SURFACES,
): string[] {
  const drawn = new Set<Scenario | undefined>(
    surfaces.flatMap((surface) => Object.values(surface.scenarios)),
  );
  const problems: string[] = [];
  for (const [key, scenario] of Object.entries(list.states)) {
    const hasStory = scenario !== undefined && drawn.has(scenario);
    const hasReason = key in list.notShown;
    if (!hasStory && !hasReason) {
      problems.push(`${list.name}: ${key} has no story and no reason.`);
    }
    if (hasStory && hasReason) {
      problems.push(`${list.name}: ${key} has a story and a reason.`);
    }
  }
  for (const key of Object.keys(list.notShown)) {
    if (!(key in list.states)) {
      problems.push(`${list.name}: ${key} is not in the list.`);
    }
  }
  return problems;
}
