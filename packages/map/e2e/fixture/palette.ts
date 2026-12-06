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

const TOOLS: PaletteGroup = { id: "page", title: "Page", order: 20 };
const STYLE: PaletteGroup = { id: "look", title: "Page look", order: 21 };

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
  { id: "layers", title: "Page layers", group: TOOLS, run: ran("Page layers") },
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

/** `?rows=40` adds that many more commands, enough to need a scrolling list. */
const MORE: PaletteGroup = { id: "more", title: "More", order: 22 };
const extra = Number(new URLSearchParams(location.search).get("rows") ?? 0);
element.registerCommands(() =>
  Array.from({ length: extra }, (_, index) => ({
    id: `more.${index}`,
    title: `Extra command ${index + 1}`,
    group: MORE,
    run: ran(`Extra command ${index + 1}`),
  })),
);

const opener = document.createElement("button");
opener.type = "button";
opener.textContent = "Commands";
opener.className = styles.opener;
opener.addEventListener("click", () => element.openPalette());
document.body.append(element, opener);
