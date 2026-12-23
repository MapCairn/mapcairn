// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The map the command palette state draws: one whole map over fake services
 * with a few commands of the page's own, shared by the fixture's palette page
 * and the Storybook workbench. The fake engine draws nothing, so what shows is
 * the chrome and the dialog. A command that runs sets `data-ran` on the map to
 * its title, so a spec can see which one ran.
 */
import "@mapcairn/theme/tokens.css";
import "./fixture.css";
import { createFakeServices, type MapCommandGroup } from "@mapcairn/core";
import { defineMapCairnElement, type MapCairnMapElement } from "../../src";
import * as styles from "./palette.css";

const TOOLS: MapCommandGroup = { id: "page", title: "Page", order: 20 };
const STYLE: MapCommandGroup = { id: "look", title: "Page look", order: 21 };
const MORE: MapCommandGroup = { id: "more", title: "More", order: 22 };

/**
 * Makes the palette state's map, with its commands registered. It is not
 * attached to the page.
 *
 * @param extraRows How many more commands to add, enough to need a scrolling list.
 */
export function createPaletteMap(extraRows = 0): MapCairnMapElement {
  defineMapCairnElement();
  const element = document.createElement("mapcairn-map") as MapCairnMapElement;
  element.className = styles.map;
  element.setAttribute("tools", "search layers settings");
  element.setAttribute("main-landmark", "");
  Object.assign(element, { services: createFakeServices() });

  const ran = (title: string) => () => {
    element.dataset.ran = title;
  };

  element.registerCommands(() => [
    {
      id: "layers",
      title: "Page layers",
      group: TOOLS,
      run: ran("Page layers"),
    },
    {
      id: "settings",
      title: "Page settings",
      group: TOOLS,
      detail: "Opens",
      run: ran("Page settings"),
    },
    {
      id: "locate",
      title: "Page locate",
      group: TOOLS,
      unavailableReason: () => "Location is not available here.",
      run: ran("Page locate"),
    },
    {
      id: "light",
      title: "Page daylight",
      group: STYLE,
      run: ran("Page daylight"),
    },
    {
      id: "dark",
      title: "Page midnight",
      group: STYLE,
      detail: "On",
      run: ran("Page midnight"),
    },
  ]);
  element.registerCommands(() =>
    Array.from({ length: extraRows }, (_, index) => ({
      id: `more.${index}`,
      title: `Extra command ${index + 1}`,
      group: MORE,
      run: ran(`Extra command ${index + 1}`),
    })),
  );
  return element;
}
