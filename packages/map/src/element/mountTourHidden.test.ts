// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map does with the tour card's slot: it is hidden (inert)
 * while a modal sheet is open, so the card asks for no focus it cannot take,
 * and shown again once the sheet closes.
 */
import { MemorySettingsStore, type Services } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MountTour } from "./types";

afterEach(destroyMounted);

const TOUR: MountTour = {
  version: 1,
  welcome: {
    heading: "New here?",
    text: "A short tour of the depot map.",
    announcement: "A tour of the depot map is on offer.",
  },
  ending: { heading: "That is the tour", text: "Help can start it again." },
  steps: [
    {
      id: "search",
      heading: "Find a place",
      text: "Type a name.",
      advance: { kind: "surface", surface: "search" },
    },
  ],
};

describe("the tour card of a mounted map", () => {
  it("is told its slot is hidden while a modal sheet is open, and shown once it closes", async () => {
    const element = container();
    const tools = harness();
    await drawn(
      mountOn(
        element,
        {
          ...tools,
          dependencies: {
            ...tools.dependencies,
            decorateServices: (built: Services) => ({
              ...built,
              settings: new MemorySettingsStore({
                persistent: true,
                initial: { tourSeen: null },
              }),
            }),
          },
        },
        { tools: ["map-options"], tour: TOUR },
      ),
    );
    const slot = () =>
      element.querySelector<HTMLElement>(':scope [data-chrome="tour"]');
    await vi.waitFor(() => expect(slot()).not.toBeNull());
    expect(slot()?.hasAttribute("inert")).toBe(false);

    (await button(element, "Map options")).click();
    (await button(element, "Resize panel")).click();
    await vi.waitFor(() => expect(slot()?.hasAttribute("inert")).toBe(true));

    (await button(element, "Close")).click();
    await vi.waitFor(() => expect(slot()?.hasAttribute("inert")).toBe(false));
  });
});
