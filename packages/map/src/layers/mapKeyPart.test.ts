// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageStore,
  FakeLayerCatalog,
  FakeMessageCatalog,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { screen } from "@testing-library/dom";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMountSessions } from "../element/mountSessions";
import { definePrivateElements } from "../lit/elements";
import { type MountedLeaf, mountLeaf } from "../lit/mountLeaf";
import type { PrivateElementTags } from "../lit/privateElements";
import { createDataLayersReader } from "./dataLayersReader";
import { elementHost } from "./MapKey.css";
import { mapKeyContent } from "./mapKeyContent";
import { mapKeyPart } from "./mapKeyPart";
import type { MapKeyProps } from "./mapKeyProps";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

interface Viewport {
  readonly width: number;
  readonly height: number;
}

const DESKTOP: Viewport = { width: 1280, height: 720 };
const PHONE: Viewport = { width: 390, height: 844 };
const DEFINITIONS: readonly LayerDefinition[] = [
  SAMPLE_FEED_LAYER,
  SAMPLE_ALERT_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
];

const drawn: MountedLeaf<"mapKey", MapKeyProps>[] = [];
const stops: (() => void)[] = [];

/** One or more keys over the layers a person has on, drawn again as the layers change, as the chrome does. */
function setup(
  options: {
    readonly viewport?: Viewport;
    readonly props?: Partial<MapKeyProps>;
    readonly messages?: FakeMessageCatalog;
    readonly prefixes?: readonly string[];
  } = {},
) {
  const {
    viewport = DESKTOP,
    props = {},
    messages = new FakeMessageCatalog(),
    prefixes = ["key-first"],
  } = options;
  const services = createFakeServices({
    layers: new FakeLayerCatalog(DEFINITIONS),
  });
  const sessions = createMountSessions({
    services,
    messageStore: createMessageStore(services),
    label: undefined,
    draw: {
      active: () => false,
      getAdapter: () => null,
      linkedShapes: () => undefined,
      linkState: () => ({}),
    },
    layers: { initial: undefined },
  });
  const stopLayers = sessions.layers.connect();
  const reader = createDataLayersReader(sessions.layers);
  let current = viewport;
  const propsOf = (idPrefix: string): MapKeyProps => ({
    content: mapKeyContent(reader.read("en").layers, messages),
    idPrefix,
    viewport: current,
    ...props,
  });
  const keys = prefixes.map((prefix) => {
    const key = mountLeaf(tags, mapKeyPart, propsOf(prefix));
    drawn.push(key);
    document.body.append(key.element);
    return key;
  });
  const redraw = () => {
    keys.forEach((key, index) => {
      key.update(propsOf(prefixes[index] as string));
    });
  };
  const stopFollowing = sessions.layers.subscribe(redraw);
  stops.push(() => {
    stopFollowing();
    stopLayers();
    sessions.dispose();
  });
  return {
    keys,
    /** Draws again with a new viewport, as rotating a phone or resizing a window does. */
    resize: (next: Viewport) => {
      current = next;
      redraw();
    },
    turnOn: (...ids: string[]) => {
      for (const id of ids) {
        sessions.layers.setEnabled(id, true);
      }
    },
    turnOff: (...ids: string[]) => {
      for (const id of ids) {
        sessions.layers.setEnabled(id, false);
      }
    },
  };
}

afterEach(() => {
  for (const key of drawn.splice(0)) {
    key.destroy();
  }
  for (const stop of stops.splice(0)) {
    stop();
  }
});

const region = () => screen.queryByRole("region", { name: "Map key" });
const toggle = () => screen.getByRole("button", { name: /^Key, \d+ layers?$/ });
const expanded = () => toggle().getAttribute("aria-expanded");

describe("the map key as a part", () => {
  it("is drawn at once, in a host that makes no box, once a layer that is on has a key", () => {
    const { turnOn, keys } = setup();
    turnOn(SAMPLE_FEED_LAYER.id);

    const key = region() as HTMLElement;
    expect(key.parentElement).toBe(keys[0]?.element);
    expect(key.parentElement?.className).toBe(elementHost);
  });

  it("shows nothing while no layer that is on has a key", () => {
    const { turnOn } = setup();
    expect(region()).toBeNull();

    turnOn(SAMPLE_TILE_LAYER.id);

    expect(region()).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has a block for each layer that is on, and takes one back when it is turned off", () => {
    const { turnOn, turnOff } = setup();

    turnOn(SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id);
    expect(screen.getByTestId("map-key-sample-points")).toBeInTheDocument();
    expect(screen.getByTestId("map-key-sample-alerts")).toBeInTheDocument();

    turnOff(SAMPLE_FEED_LAYER.id);
    expect(screen.queryByTestId("map-key-sample-points")).toBeNull();
    turnOff(SAMPLE_ALERT_LAYER.id);
    expect(region()).toBeNull();
  });

  it("words itself from the catalog it is given, with the layer count as a plural", () => {
    const messages = new FakeMessageCatalog({
      language: "af",
      overrides: {
        "layers.key.title": "Kaartlegende",
        "layers.key.toggle": "Legende, {count} laag|Legende, {count} lae",
      },
    });
    const { turnOn } = setup({ messages });

    turnOn(SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id);

    expect(screen.getByRole("region", { name: "Kaartlegende" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Legende, 2 lae" })).toBeTruthy();
    expect(messages.calls).toContainEqual({
      key: "layers.key.toggle",
      params: { count: 2 },
    });
  });

  describe("how it starts", () => {
    it("follows the chrome's viewport: open on a desktop, minimized on a phone", () => {
      const desktop = setup({ viewport: DESKTOP });
      desktop.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("true");
      for (const key of drawn.splice(0)) {
        key.destroy();
      }

      const phone = setup({ viewport: PHONE });
      phone.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");
    });

    it("follows the viewport as it changes, until it is decided", () => {
      const { turnOn, resize } = setup({ viewport: { width: 0, height: 0 } });
      turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");

      resize(DESKTOP);
      expect(expanded()).toBe("true");
      resize(PHONE);
      expect(expanded()).toBe("true");
    });

    it("takes the host's choice over the screen", () => {
      const open = setup({
        viewport: PHONE,
        props: { defaultMinimized: false },
      });
      open.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("true");
      for (const key of drawn.splice(0)) {
        key.destroy();
      }

      const minimized = setup({
        viewport: DESKTOP,
        props: { defaultMinimized: true },
      });
      minimized.turnOn(SAMPLE_FEED_LAYER.id);
      expect(expanded()).toBe("false");
    });
  });

  it("names its parts from the id prefix it is given, so two on a page never share an id", () => {
    const { turnOn } = setup({ prefixes: ["key-first", "key-second"] });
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
});
