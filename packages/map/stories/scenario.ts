// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * A scenario is one state of a tool or panel: the tools a map offers, how the
 * fakes are scripted before it draws and what a person does to reach the
 * state. A story is a scenario drawn by `scenarioStory`, so every state is
 * written once, over the same fakes the tests use, and a language or theme
 * change draws it again.
 */
import {
  createFakeServices,
  type FakeServices,
  type Services,
} from "@mapcairn/core";
import type { StoryObj } from "@storybook/web-components-vite";
import { expect, waitFor } from "storybook/test";
import type { MapCairnMapElement } from "../src";
import { DRAW_WAIT_MS } from "./drive";
import { mapElement } from "./support";

/** One state of a tool or panel. */
export interface Scenario {
  /** The tool names the map offers, separated by spaces. */
  readonly tools: string;
  /** Replaces a service before the map draws, as a page does. */
  readonly overrides?: Partial<Services>;
  /** Scripts the fakes before the map draws. */
  readonly script?: (services: FakeServices) => void;
  /** Sets what a page gives the element besides its services, such as the notice for an engine that cannot run. */
  readonly configure?: (element: MapCairnMapElement) => void;
  /** What a person does to reach the state, once the map has drawn. Without it the state is the map as drawn. */
  readonly play?: (steps: Steps) => Promise<void>;
  /** False when the map never draws, as when the engine cannot start. */
  readonly drawsMap?: boolean;
  /**
   * The SDK's own `console.error` reports of the failure the state shows, which
   * the story lets through to nobody, so the console stays free of errors that
   * are not expected. Any other error still reaches the console.
   */
  readonly expectedConsoleErrors?: readonly RegExp[];
  /**
   * A finding the accessibility panel reports in the interface that the
   * workbench cannot decide, named here so the panel lists it as a to-do and
   * the story does not fail for it.
   */
  readonly knownA11yIssue?: string;
}

/** What a scenario's `play` has to work with. */
export interface Steps {
  /** The map element the story drew. */
  readonly element: MapCairnMapElement;
  /** The fakes behind its services, to script a change after it drew. */
  readonly services: FakeServices;
}

/** The services each drawn map was given, so `play` can reach the fakes the element copied. */
const servicesOf = new WeakMap<HTMLElement, FakeServices>();

/** The `<mapcairn-map>` a story drew. */
function drawnElement(canvasElement: HTMLElement): MapCairnMapElement {
  const element = canvasElement.querySelector("mapcairn-map");
  if (element === null) {
    throw new Error("The story drew no map.");
  }
  return element as MapCairnMapElement;
}

/** Makes a story from a scenario. */
export function scenarioStory(scenario: Scenario): StoryObj {
  return {
    parameters: {
      layout: "fullscreen",
      ...(scenario.knownA11yIssue === undefined
        ? {}
        : {
            a11y: { test: "todo" },
            docs: { description: { story: scenario.knownA11yIssue } },
          }),
    },
    beforeEach: () => holdExpectedErrors(scenario.expectedConsoleErrors ?? []),
    render: (_args, { globals }) => {
      const services = createFakeServices(scenario.overrides);
      scenario.script?.(services);
      const element = mapElement({ tools: scenario.tools, globals, services });
      scenario.configure?.(element);
      servicesOf.set(element, services);
      return element;
    },
    play: async ({ canvasElement }) => {
      const element = drawnElement(canvasElement);
      const services = servicesOf.get(element);
      if (services === undefined) {
        return;
      }
      if (scenario.drawsMap !== false) {
        await untilMounted(element, services);
      }
      await scenario.play?.({ element, services });
    },
  };
}

/** Waits until the element has a map and its engine has mounted, which is when buttons and commands work. */
async function untilMounted(
  element: MapCairnMapElement,
  services: FakeServices,
): Promise<void> {
  await waitFor(
    async () => {
      await expect(element.map).toBeDefined();
      await expect(services.fakes.maps[0]?.mountCount).toBeGreaterThan(0);
    },
    { timeout: DRAW_WAIT_MS },
  );
}

/**
 * Keeps the errors a state expects out of the console while its story is
 * drawn, and puts `console.error` back afterwards.
 */
function holdExpectedErrors(expected: readonly RegExp[]): () => void {
  const report = console.error;
  console.error = (...details: unknown[]) => {
    if (!expected.some((pattern) => pattern.test(String(details[0])))) {
      report(...details);
    }
  };
  return () => {
    console.error = report;
  };
}
