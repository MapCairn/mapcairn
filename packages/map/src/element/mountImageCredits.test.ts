// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The credits a mounted map draws into a saved image: the same ones it lists
 * on screen, because a provider's terms ask for them on a copy of its map too.
 */
import {
  type FakeMapAdapter,
  FakeRoutingProvider,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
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

interface Mounted {
  readonly element: HTMLElement;
  readonly adapter: FakeMapAdapter;
}

async function drawnMap(options: MapCairnOptions): Promise<Mounted> {
  const tools = harness();
  const element = container();
  const handle = remember(mount(element, options, tools.dependencies));
  await drawn(handle);
  return { element, adapter: tools.adapters[0] as FakeMapAdapter };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

/** Opens Map options, presses Save image and returns the credits it asked for. */
async function savedCredits(mounted: Mounted): Promise<string | undefined> {
  const before = mounted.adapter.imageRequests.length;
  const save = mounted.element.querySelector<HTMLElement>(
    '[data-testid="save-image-button"]',
  );
  if (!save) {
    (await button(mounted.element, "Map options")).click();
  }
  (await find(mounted.element, '[data-testid="save-image-button"]')).click();
  await vi.waitFor(() =>
    expect(mounted.adapter.imageRequests.length).toBeGreaterThan(before),
  );
  return mounted.adapter.imageRequests[before]?.attribution;
}

describe("the credits in a saved image of a mounted map", () => {
  it("are the basemap's and the engine's", async () => {
    const mounted = await drawnMap({ tools: ["map-options"] });
    const credits = await savedCredits(mounted);
    expect(credits).toContain("OpenStreetMap contributors");
    expect(credits).toContain("MapLibre");
  });

  it("add those of the layers that are on, and only those", async () => {
    const mounted = await drawnMap({
      tools: ["map-options"],
      layers: [SAMPLE_TILE_LAYER],
    });
    const off = await savedCredits(mounted);
    const layerCredit = SAMPLE_TILE_LAYER.attribution[0]?.text ?? "";
    expect(layerCredit).not.toBe("");
    expect(off).not.toContain(layerCredit);
    const toggle = await find(
      mounted.element,
      `[data-testid="layer-${SAMPLE_TILE_LAYER.id}"] [role="switch"]`,
    );
    toggle.click();
    // The box turns at once; `data-state` follows what the layer list kept.
    await vi.waitFor(() =>
      expect(toggle.getAttribute("data-state")).toBe("checked"),
    );
    expect(await savedCredits(mounted)).toContain(layerCredit);
  });

  it("add the routing provider's while a route is drawn", async () => {
    const routing = new FakeRoutingProvider();
    Object.assign(routing, { credits: [{ text: "Routes by Example" }] });
    const mounted = await drawnMap({
      tools: ["directions", "map-options"],
      services: { routing },
    });
    expect(await savedCredits(mounted)).not.toContain("Routes by Example");
    (await button(mounted.element, "Directions")).click();
    await find(mounted.element, '[data-testid="directions-panel"]');
    mounted.adapter.simulateClick({ lat: 1, lng: 1 });
    mounted.adapter.simulateClick({ lat: 1, lng: 2 });
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelectorAll('[data-testid="directions-stop-row"]'),
      ).toHaveLength(2),
    );
    (
      await find(mounted.element, '[data-testid="directions-get-route"]')
    ).click();
    await find(mounted.element, '[data-testid="directions-result"]');
    expect(await savedCredits(mounted)).toContain("Routes by Example");
  });
});
