// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The command palette state: one whole map over fake services, with a page
 * control that calls `openPalette()` and a few commands of the page's own. The
 * fake engine draws nothing, so what the page shows is the chrome and the
 * dialog. A command that runs sets `data-ran` on the map to its title, so a
 * spec can see which one ran.
 */
import "@mapcairn/theme/tokens.css";
import "./fixture.css";
import { createFakeServices, type PaletteGroup } from "@mapcairn/core";
import { defineMapCairnElement, type MapCairnMapElement } from "../../src";
import * as styles from "./palette.css";

const TOOLS: PaletteGroup = { id: "tools", title: "Tools", order: 0 };
const STYLE: PaletteGroup = { id: "style", title: "Map style", order: 1 };

defineMapCairnElement();
const element = document.createElement("mapcairn-map") as MapCairnMapElement;
element.className = styles.map;
element.setAttribute("tools", "search layers settings");
element.setAttribute("main-landmark", "");
Object.assign(element, { services: createFakeServices() });

function ran(title: string): () => void {
  return () => {
    element.dataset.ran = title;
  };
}

element.registerCommands(() => [
  { id: "layers", title: "Open Layers", group: TOOLS, run: ran("Open Layers") },
  {
    id: "settings",
    title: "Open Settings",
    group: TOOLS,
    detail: "Opens",
    run: ran("Open Settings"),
  },
  {
    id: "locate",
    title: "Locate me",
    group: TOOLS,
    unavailableReason: () => "Location is not available here.",
    run: ran("Locate me"),
  },
  { id: "light", title: "Light", group: STYLE, run: ran("Light") },
  { id: "dark", title: "Dark", group: STYLE, detail: "On", run: ran("Dark") },
]);

const opener = document.createElement("button");
opener.type = "button";
opener.textContent = "Commands";
opener.className = styles.opener;
opener.addEventListener("click", () => element.openPalette());
document.body.append(element, opener);
