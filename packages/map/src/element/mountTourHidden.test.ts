// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map tells the tour card about its slot: the card is hidden
 * while the chrome hides the slot (a modal sheet), so it asks for no focus it
 * cannot take. The card is wrapped to record what it is told, because the page
 * has no focus to show it by.
 */
import { MemorySettingsStore, type Services } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TourCardProps } from "../tools";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MountTour } from "./types";

const told = vi.hoisted(() => ({ hidden: [] as boolean[] }));

vi.mock("../tools/Tour/TourCard", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../tools/Tour/TourCard")>();
  return {
    ...original,
    TourCard: (props: TourCardProps) => {
      told.hidden.push(props.hidden);
      return original.TourCard(props);
    },
  };
});

afterEach(() => {
  told.hidden.length = 0;
  destroyMounted();
});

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
    await vi.waitFor(() => expect(told.hidden.length).toBeGreaterThan(0));
    expect(told.hidden.at(-1)).toBe(false);

    (await button(element, "Map options")).click();
    (await button(element, "Resize panel")).click();
    await vi.waitFor(() => expect(told.hidden.at(-1)).toBe(true));

    (await button(element, "Close")).click();
    await vi.waitFor(() => expect(told.hidden.at(-1)).toBe(false));
  });
});
