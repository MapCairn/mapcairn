// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  FakeMapAdapter,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { useMemo } from "react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../host";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider, useMessages } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { useDataLayers } from "./dataLayersHarness";
import { MapKey, type MapKeyProps } from "./MapKey";
import { elementHost } from "./MapKey.css";
import { mapKeyContent } from "./mapKeyContent";
import type { DataLayers } from "./useDataLayers";

beforeAll(async () => {
  await privateElements.define();
});

interface Viewport {
  readonly width: number;
  readonly height: number;
}

const DESKTOP: Viewport = { width: 1280, height: 720 };
const PHONE: Viewport = { width: 390, height: 844 };
/** Names that tell the keys of one page apart, as many as a test draws. */
const KEY_NAMES = ["first", "second"] as const;

function setup(
  options: {
    readonly definitions?: readonly LayerDefinition[];
    readonly viewport?: Viewport;
    readonly props?: Partial<MapKeyProps>;
    readonly messages?: FakeMessageCatalogue;
    readonly keys?: number;
  } = {},
) {
  const {
    definitions = [
      SAMPLE_FEED_LAYER,
      SAMPLE_ALERT_LAYER,
      SAMPLE_HEATMAP_LAYER,
      SAMPLE_TILE_LAYER,
    ],
    viewport = DESKTOP,
    props = {},
    messages,
    keys = 1,
  } = options;
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(definitions),
    ...(messages ? { messages } : {}),
  });
  const handle: { current: DataLayers | null } = { current: null };
  function Harness({ current }: { readonly current: Viewport }) {
    const layers = useDataLayers({ now: () => Date.UTC(2026, 10, 9, 12) });
    handle.current = layers;
    const catalogue = useMessages();
    const content = useMemo(
      () => mapKeyContent(layers.layers, catalogue),
      [layers.layers, catalogue],
    );
    return KEY_NAMES.slice(0, keys).map((name) => (
      <MapKey
        key={name}
        content={content}
        idPrefix={`key-${name}`}
        viewport={current}
        {...props}
      />
    ));
  }
  const map = testMapContext({ adapter: new FakeMapAdapter() });
  const tree = (current: Viewport) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider value={map}>
          <Harness current={current} />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(viewport));
  return {
    ...view,
    /** Re-renders with a new viewport, as rotating a phone or resizing a window does. */
    resize: (next: Viewport) => view.rerender(tree(next)),
    turnOn: (...ids: string[]) =>
      act(() => {
        for (const id of ids) {
          handle.current?.setEnabled(id, true);
        }
      }),
    turnOff: (...ids: string[]) =>
      act(() => {
        for (const id of ids) {
          handle.current?.setEnabled(id, false);
        }
      }),
  };
}

const region = () => screen.queryByRole("region", { name: "Map key" });
const toggle = () => screen.getByRole("button", { name: /^Key, \d+ layers?$/ });

describe("MapKey", () => {
  it("draws the key in the commit it is drawn in, with a host that makes no box", () => {
    const { turnOn, container } = setup();
    turnOn(SAMPLE_FEED_LAYER.id);

    const key = region() as HTMLElement;
    expect(key.parentElement?.localName).toMatch(/^mapcairn-map-key-/);
    expect(key.parentElement?.className).toBe(elementHost);
    expect(container.contains(key)).toBe(true);
  });

  it("shows nothing while no layer that is on has a key", () => {
    const { turnOn } = setup();
    expect(region()).toBeNull();

    turnOn(SAMPLE_TILE_LAYER.id);

    expect(region()).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("hands over the layers that are on, a block for each, and takes one back when it is turned off", () => {
    const { turnOn, turnOff } = setup();

    turnOn(SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id);
    expect(screen.getByTestId("map-key-sample-points")).toBeInTheDocument();
    expect(screen.getByTestId("map-key-sample-alerts")).toBeInTheDocument();

    turnOff(SAMPLE_FEED_LAYER.id);
    expect(screen.queryByTestId("map-key-sample-points")).toBeNull();
    turnOff(SAMPLE_ALERT_LAYER.id);
    expect(region()).toBeNull();
  });

  it("asks the catalogue by key, with the layer count as a plural parameter", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "layers.key.title": "Kaartlegende",
        "layers.key.toggle": "Legende, {count} laag|Legende, {count} lae",
        "layers.key.nameKey": "{name}-legende",
      },
    });
    const { turnOn } = setup({ messages });

    turnOn(SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id);

    expect(screen.getByRole("region", { name: "Kaartlegende" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Legende, 2 lae" })).toBeTruthy();
    expect(
      screen.getByRole("list", { name: `${SAMPLE_FEED_LAYER.name}-legende` }),
    ).toBeTruthy();
    expect(messages.calls).toContainEqual({
      key: "layers.key.toggle",
      params: { count: 2 },
    });
  });

  describe("hands over how it starts", () => {
    const expanded = () => toggle().getAttribute("aria-expanded");

    it("the chrome's viewport: open on a desktop, minimised on a phone", () => {
      const desktop = setup({ viewport: DESKTOP });
      desktop.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("true");
      desktop.unmount();

      const phone = setup({ viewport: PHONE });
      phone.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");
    });

    it("the chrome's viewport as it changes, until it is decided", () => {
      const { turnOn, resize } = setup({ viewport: { width: 0, height: 0 } });
      turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");

      resize(DESKTOP);
      expect(expanded()).toBe("true");
      resize(PHONE);
      expect(expanded()).toBe("true");
    });

    it("the host's choice, over the screen", () => {
      const open = setup({
        viewport: PHONE,
        props: { defaultMinimised: false },
      });
      open.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("true");
      open.unmount();

      const minimised = setup({
        viewport: DESKTOP,
        props: { defaultMinimised: true },
      });
      minimised.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");
    });
  });

  it("names its parts from the id prefix it is given, so two on a page never share an id", () => {
    const { turnOn } = setup({ keys: 2 });
    turnOn(SAMPLE_FEED_LAYER.id);

    const regions = screen.getAllByRole("region", { name: "Map key" });
    const ids = regions.map((key) => key.getAttribute("aria-labelledby"));
    expect(ids).toHaveLength(2);
    expect(ids[0]).toContain("key-first");
    expect(ids[1]).toContain("key-second");
    for (const id of ids) {
      expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1);
    }
  });

  it("draws nothing on a server, and no style attribute", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <MapContext.Provider value={testMapContext()}>
          <MapKey content={null} idPrefix="key" viewport={DESKTOP} />
        </MapContext.Provider>
      </ServicesProvider>,
    );

    expect(html).not.toContain("map-key");
    expect(html).not.toMatch(/style=/);
  });
});
