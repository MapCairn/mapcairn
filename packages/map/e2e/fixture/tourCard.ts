// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The tour card layout state: one whole map over fake services, whose settings
 * hold no answer to a tour, given a tour of one step. The fake engine draws
 * nothing, so what the page shows is the chrome and the welcome card in it.
 */
import "@mapcairn/theme/tokens.css";
import "./fixture.css";
import { createFakeServices } from "@mapcairn/core";
import { defineMapCairnElement, type MapCairnMapElement } from "../../src";
import * as styles from "./tourCard.css";

const tour: NonNullable<MapCairnMapElement["tour"]> = {
  version: 1,
  welcome: {
    heading: "New to this map?",
    text: "A short tour shows what the map can do.",
    announcement: "A tour of this map is on offer.",
  },
  ending: { heading: "Tour finished", text: "Help can start it again." },
  steps: [
    {
      id: "layers",
      heading: "Turn on a layer",
      text: "Open Map options and switch a layer on.",
      advance: { kind: "layer-on" },
      target: "map-options",
      side: "end",
    },
  ],
};

defineMapCairnElement();
const element = document.createElement("mapcairn-map") as MapCairnMapElement;
element.className = styles.map;
element.setAttribute("tools", "search map-options settings");
element.setAttribute("main-landmark", "");
Object.assign(element, { services: createFakeServices(), tour });
document.body.append(element);
