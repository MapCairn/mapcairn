// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { userEvent } from "storybook/test";
import { byTestId } from "../drive";
import type { Scenario, Steps } from "../scenario";
import { LAYERS, openLayers, POINTS, RAINFALL_LAYER, turnOn } from "./layers";

/** Scripts the layers every key state lists, and the points the feed answers with. */
const withLayers: Scenario["script"] = ({ fakes }) => {
  fakes.layers.setLayers(LAYERS);
  fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
};

/** Turns the layers on, in order, from the layers sheet. */
function turningOn(...layerIds: readonly string[]): Scenario["play"] {
  return async (steps) => {
    await openLayers(steps);
    for (const layerId of layerIds) {
      await turnOn(steps, layerId);
    }
    await byTestId(steps.element, "map-key");
  };
}

/** Sets the key open or minimised, whichever it started as. */
async function setKeyExpanded(
  { element }: Steps,
  expanded: boolean,
): Promise<void> {
  const toggle = await byTestId(element, "map-key-toggle");
  if (toggle.getAttribute("aria-expanded") !== String(expanded)) {
    await userEvent.click(toggle);
  }
}

/** The states of the key, which lists what each layer that is on draws. */
export const KEY_SCENARIOS = {
  OneLayer: {
    tools: "layers",
    script: withLayers,
    play: async (steps) => {
      await turningOn(SAMPLE_FEED_LAYER.id)?.(steps);
      await setKeyExpanded(steps, true);
    },
  },
  SeveralLayers: {
    tools: "layers",
    script: withLayers,
    play: async (steps) => {
      await turningOn(SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id)?.(steps);
      await setKeyExpanded(steps, true);
    },
  },
  WordsOnly: {
    tools: "layers",
    script: withLayers,
    play: async (steps) => {
      await turningOn(RAINFALL_LAYER.id)?.(steps);
      await setKeyExpanded(steps, true);
    },
  },
  Minimised: {
    tools: "layers",
    script: withLayers,
    play: async (steps) => {
      await turningOn(SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id)?.(steps);
      await setKeyExpanded(steps, false);
    },
  },
} as const satisfies Record<string, Scenario>;
