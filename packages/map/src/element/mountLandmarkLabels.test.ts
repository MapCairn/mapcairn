// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The landmark names of the end stack, the credits, the search pill and the
 * measure and draw toolbars on a mounted map. The chrome words them, from the catalogue and the
 * map's label, and hands the words to the parts, which read neither.
 */
import { FakeSearchProvider } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);

async function drawnMap(options: MapCairnOptions): Promise<HTMLElement> {
  const element = container();
  await drawn(remember(mount(element, options, harness().dependencies)));
  return element;
}

function labelled(element: HTMLElement, name: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(`[aria-label="${name}"]`);
    expect(found, name).not.toBeNull();
    return found as HTMLElement;
  });
}

describe("the landmark names of a mounted map", () => {
  it("leave the end stack and the credits with their own names for a map with no label", async () => {
    const element = await drawnMap({});

    await labelled(element, "Map tools");
    await labelled(element, "Map credits");
    expect(element.querySelector('[aria-label*="("]')).toBeNull();
    await button(element, "Zoom in");
  });

  it("carry the map's label on the end stack and the credits, and on no button", async () => {
    const element = await drawnMap({ label: "Pine" });

    await labelled(element, "Map tools (Pine)");
    await labelled(element, "Map credits (Pine)");
    await labelled(element, "Map scale (Pine)");
    await button(element, "Zoom in");
  });

  it("carry the map's label on the measure toolbar, words the chrome gives it", async () => {
    const element = await drawnMap({ label: "Pine", tools: ["measure"] });

    (await button(element, "Measure distance and area")).click();

    await labelled(element, "Measurement (Pine)");
  });

  it("carry the map's label on the draw toolbar, words the chrome gives it", async () => {
    const element = await drawnMap({ label: "Pine", tools: ["draw"] });

    (await button(element, "Draw shapes")).click();

    await labelled(element, "Drawing (Pine)");
  });

  it("carry the map's label on the search pill, words the chrome gives it", async () => {
    const element = await drawnMap({
      label: "Pine",
      tools: ["search"],
      services: { search: new FakeSearchProvider() },
    });

    await vi.waitFor(() =>
      expect(
        element.querySelector('[role="search"][aria-label="Search (Pine)"]'),
      ).not.toBeNull(),
    );
  });

  it("leave those toolbars with their own names for a map with no label", async () => {
    const element = await drawnMap({ tools: ["measure"] });

    (await button(element, "Measure distance and area")).click();
    await labelled(element, "Measurement");
    expect(element.querySelector('[aria-label*="("]')).toBeNull();
  });
});
