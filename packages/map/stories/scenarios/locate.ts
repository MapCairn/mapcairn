// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type LocationErrorKind, SAMPLE_FEED_LAYER } from "@mapcairn/core";
import { userEvent, within } from "storybook/test";
import { buttonNamed, byTestId, named, pressButton } from "../drive";
import type { Scenario, Steps } from "../scenario";
import { LAYERS, openLayers, turnOn } from "./layers";

/** Presses Locate me. */
async function locate({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.endStack.locate");
}

/** A request for the person's location that fails for the reason given. */
function failing(kind: LocationErrorKind): Scenario {
  return {
    tools: "locate",
    script: ({ fakes }) => fakes.location.failWith(kind),
    play: async (steps) => {
      await locate(steps);
      await byTestId(steps.element, "locate-error");
    },
  };
}

/** The states of Locate me, one failure for each reason the location provider gives. */
export const LOCATE_FAILURES: Readonly<Record<LocationErrorKind, Scenario>> = {
  denied: failing("denied"),
  unavailable: failing("unavailable"),
  timeout: failing("timeout"),
};

/** The states of Locate me. */
export const LOCATE_SCENARIOS = {
  Ready: { tools: "locate" },
  Locating: {
    tools: "locate",
    script: ({ fakes }) => {
      fakes.location.holdNext();
    },
    play: locate,
  },
  Located: {
    tools: "locate",
    play: async (steps) => {
      await locate(steps);
      await buttonNamed(steps.element, "chrome.endStack.locate");
    },
  },
  Denied: LOCATE_FAILURES.denied,
  Unavailable: LOCATE_FAILURES.unavailable,
  TimedOut: LOCATE_FAILURES.timeout,
} as const satisfies Record<string, Scenario>;

/** Every tool the palette lists commands for. */
const PALETTE_TOOLS = "search layers directions draw locate settings commands";

/** Opens the command palette and waits for its dialog. */
async function openCommandPalette({ element }: Steps): Promise<HTMLElement> {
  await pressButton(element, "chrome.bar.commands");
  return within(element).findByRole("dialog");
}

/** The command palette, over the commands the map offers by itself. */
export const COMMANDS_SCENARIOS = {
  Palette: {
    tools: "search layers directions draw locate settings commands",
    play: async (steps) => {
      await pressButton(steps.element, "chrome.bar.commands");
      await within(steps.element).findByRole("dialog");
    },
  },
  LocationUnavailable: {
    tools: PALETTE_TOOLS,
    script: ({ fakes }) => fakes.location.failWith("denied"),
    play: async (steps) => {
      await locate(steps);
      await byTestId(steps.element, "locate-error");
      const dialog = await openCommandPalette(steps);
      await within(dialog).findByText(named("palette.unavailable.location"));
    },
  },
  LayerUnavailable: {
    tools: PALETTE_TOOLS,
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.fail(SAMPLE_FEED_LAYER.id, "network");
    },
    play: async (steps) => {
      await openLayers(steps);
      await turnOn(steps, SAMPLE_FEED_LAYER.id);
      await byTestId(steps.element, "layer-retry-sample-points");
      const dialog = await openCommandPalette(steps);
      await within(dialog).findByText(named("palette.unavailable.layer"));
    },
  },
  NoMatches: {
    tools: "search layers directions draw locate settings commands",
    play: async (steps) => {
      await pressButton(steps.element, "chrome.bar.commands");
      const dialog = await within(steps.element).findByRole("dialog");
      await userEvent.keyboard("zzzzzz");
      await within(dialog).findByText(named("palette.onlySearch"));
    },
  },
} as const satisfies Record<string, Scenario>;
