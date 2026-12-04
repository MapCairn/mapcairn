// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  FakeMapAdapter,
  FakeMessageCatalogue,
  formatLatLng,
} from "@mapcairn/core";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import { type ReadoutPartProps, readoutPart } from "./readoutPart";
import { createReadoutPartProps } from "./readoutPartProps";
import type { MapReadoutProps } from "./readoutProps";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

const LATLNG = { lat: -26.2041, lng: 28.0473 };

const INPUTS: MapReadoutProps = {
  messages: new FakeMessageCatalogue(),
  landmarkName: "Map scale",
  adapter: null,
  view: { ...DEFAULT_FAKE_VIEW, zoom: 12.4 },
  hostElement: null,
  reducedMotion: false,
  units: "metric",
  latlng: null,
  showZoom: true,
};

let leaf: MountedLeaf<"readout", ReadoutPartProps> | undefined;

/** Draws a readout the way the chrome does: one set of part props for its life, redrawn as the inputs change. */
function draw(inputs: Partial<MapReadoutProps> = {}) {
  const partPropsOf = createReadoutPartProps();
  const mounted = mountLeaf(
    tags,
    readoutPart,
    partPropsOf({ ...INPUTS, ...inputs }),
  );
  leaf = mounted;
  document.body.append(mounted.element);
  return {
    element: mounted.element,
    redraw: (next: Partial<MapReadoutProps>) =>
      mounted.update(partPropsOf({ ...INPUTS, ...inputs, ...next })),
  };
}

afterEach(() => {
  leaf?.destroy();
  leaf = undefined;
});

const scale = (element: HTMLElement) =>
  element.querySelector('[role="img"]')?.getAttribute("aria-label") ?? null;

describe("the readout as a part", () => {
  it("is drawn at once, in a host that makes no box, as a region with the name it was given", () => {
    const { element } = draw({ latlng: LATLNG });

    expect(element.className).toBe(elementHost);
    expect(element.querySelector("section")?.getAttribute("aria-label")).toBe(
      "Map scale",
    );
    expect(element.textContent).toContain(formatLatLng(LATLNG));
  });

  it("measures the scale from the adapter, again when the view moves, and in the units it is given", () => {
    const adapter = new FakeMapAdapter();
    adapter.setView({ zoom: 12, center: { lat: -33.9, lng: 18.4 } });
    const { element, redraw } = draw({ adapter, view: adapter.getView() });
    const before = scale(element);

    adapter.setView({ zoom: 6 });
    redraw({ adapter, view: adapter.getView() });
    const zoomedOut = scale(element);
    redraw({ adapter, view: adapter.getView(), units: "imperial" });

    expect(before).not.toBeNull();
    expect(zoomedOut).not.toBe(before);
    expect(scale(element)).not.toBe(zoomedOut);
    expect(element.querySelector('[role="img"]')?.textContent).toMatch(
      /\b(ft|mi)\b/,
    );
  });

  it("draws no scale bar while there is no map", () => {
    const { element } = draw();

    expect(element.querySelector('[role="img"]')).toBeNull();
  });

  it.each([
    ["when told to", true],
    ["not when told not to", false],
  ])("shows the zoom %s, and follows it", (_name, showZoom) => {
    const { element, redraw } = draw({ latlng: LATLNG, showZoom });

    expect(element.textContent?.includes("z 12.4")).toBe(showZoom);
    redraw({ view: { ...DEFAULT_FAKE_VIEW, zoom: 13 } });
    expect(element.textContent?.includes("z 13")).toBe(showZoom);
    expect(element.textContent).toContain(formatLatLng(LATLNG));
  });
});

describe("readoutPart.configure", () => {
  it("hands the element the content, the zoom, the host, the motion preference and the leave callback", () => {
    const element = {} as ReadoutElement;
    const hostElement = document.createElement("div");
    const onCursorLeave = () => undefined;
    const content = {} as ReadoutPartProps["content"];

    readoutPart.configure(element, {
      content,
      view: { ...DEFAULT_FAKE_VIEW, zoom: 7.5 },
      hostElement,
      reducedMotion: true,
      onCursorLeave,
    });

    expect(element.content).toBe(content);
    expect(element.zoom).toBe(7.5);
    expect(element.hostElement).toBe(hostElement);
    expect(element.reducedMotion).toBe(true);
    expect(element.onCursorLeave).toBe(onCursorLeave);
  });
});
