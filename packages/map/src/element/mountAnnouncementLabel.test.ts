// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a labelled map announces, from each tool that announces: every message
 * starts with the label, once, as the browser route guide says.
 */
import {
  FakeLayerSource,
  type FakeMapAdapter,
  FakeRoutingProvider,
  type LocationProvider,
  SAMPLE_FEED_LAYER,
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

const LABEL = "Depots";

interface Mounted {
  readonly element: HTMLElement;
  readonly adapter: FakeMapAdapter;
}

async function labelledMap(options: MapCairnOptions): Promise<Mounted> {
  const tools = harness();
  const element = container();
  const handle = remember(
    mount(element, { label: LABEL, ...options }, tools.dependencies),
  );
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

/** What each live region of the map holds, in the order they are in the page. */
const messages = (element: HTMLElement): string[] =>
  [...element.querySelectorAll('[data-testid^="live-region-"]')]
    .map((region) => region.textContent?.trim() ?? "")
    .filter((text) => text !== "");

/** Waits for the map to say something that contains `text`, and returns it. */
async function heard(element: HTMLElement, text: string): Promise<string> {
  const found = await vi.waitFor(
    () => {
      const message = messages(element).find((said) => said.includes(text));
      expect(message, text).toBeDefined();
      return message as string;
    },
    { timeout: 3000 },
  );
  return found;
}

/** Waits for the map to say anything, and returns all of it. */
function heardAnything(element: HTMLElement): Promise<string[]> {
  return vi.waitFor(
    () => {
      expect(messages(element)).not.toEqual([]);
      return messages(element);
    },
    { timeout: 3000 },
  );
}

const startsWithLabelOnce = (message: string) => {
  expect(message.startsWith(`${LABEL}: `)).toBe(true);
  expect(message.split(`${LABEL}: `)).toHaveLength(2);
};

describe("what a labelled map announces", () => {
  it("starts with the label when a stop is added", async () => {
    const mounted = await labelledMap({
      tools: ["directions"],
      services: { routing: new FakeRoutingProvider() },
    });
    (await button(mounted.element, "Directions")).click();
    await find(mounted.element, '[data-testid="directions-panel"]');
    mounted.adapter.simulateClick({ lat: 1, lng: 1 });
    startsWithLabelOnce(await heard(mounted.element, "Stop A added"));
  });

  it("starts with the label once when the pin is dropped, which the controller announces", async () => {
    const mounted = await labelledMap({ tools: ["map-options"] });
    const region = await find(mounted.element, "[data-map-host]");
    region.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "p",
        bubbles: true,
        cancelable: true,
      }),
    );
    startsWithLabelOnce(await heard(mounted.element, "Pin dropped"));
  });

  it("starts with the label when a shape is drawn", async () => {
    const mounted = await labelledMap({ tools: ["draw"] });
    (await button(mounted.element, "Draw shapes")).click();
    await find(mounted.element, '[data-testid="draw-toolbar"]');
    mounted.adapter.simulateClick({ lat: 1, lng: 1 });
    startsWithLabelOnce(await heard(mounted.element, "Polygon 1"));
  });

  it("starts with the label when a point is measured", async () => {
    const mounted = await labelledMap({ tools: ["measure"] });
    (await button(mounted.element, "Measure distance and area")).click();
    await find(mounted.element, '[data-testid="measure-toolbar"]');
    mounted.adapter.simulateClick({ lat: 1, lng: 1 });
    mounted.adapter.simulateClick({ lat: 1, lng: 2 });
    for (const message of await heardAnything(mounted.element)) {
      startsWithLabelOnce(message);
    }
  });

  it("starts with the label when a layer is turned on", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_FEED_LAYER.id, []);
    const mounted = await labelledMap({
      tools: ["map-options"],
      layers: [SAMPLE_FEED_LAYER],
      services: { layerSource: source },
    });
    (await button(mounted.element, "Map options")).click();
    (
      await find(
        mounted.element,
        `[data-testid="layer-${SAMPLE_FEED_LAYER.id}"] [role="switch"]`,
      )
    ).click();
    for (const message of await heardAnything(mounted.element)) {
      startsWithLabelOnce(message);
    }
  });

  it("starts with the label when the person's place is found", async () => {
    const location = {
      locate: vi.fn(() =>
        Promise.resolve({
          position: { lat: 51.5, lng: -0.12 },
          accuracyMetres: 30,
          timestamp: 0,
        }),
      ),
      watch: vi.fn(() => () => {}),
    } as unknown as LocationProvider;
    const mounted = await labelledMap({
      tools: ["locate"],
      services: { location },
    });
    (await button(mounted.element, "Locate me")).click();
    await vi.waitFor(() => expect(location.locate).toHaveBeenCalled());
    for (const message of await heardAnything(mounted.element)) {
      startsWithLabelOnce(message);
    }
  });
});
