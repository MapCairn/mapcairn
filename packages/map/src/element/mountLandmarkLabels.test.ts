// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The landmark names of the end stack and the credits on a mounted map. The
 * chrome words them, from the catalogue and the map's label, and hands the
 * words to the parts, which read neither.
 */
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
});
