// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FakeMapAdapter,
  formatLatLng,
} from "@mapcairn/core";
import { act, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MapContext } from "../../host";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import {
  renderChrome,
  testChromeLayout,
  testMapContext,
} from "../MapChrome/chromeTestHarness";
import { MapReadout } from "./MapReadout";
import { elementHost } from "./MapReadout.css";
import type { ReadoutElement } from "./ReadoutElement";
import { SCALE_BAR_IDLE_MS } from "./scaleFade";

beforeAll(async () => {
  await privateElements.define();
});

afterEach(() => {
  vi.useRealTimers();
});

const LATLNG = { lat: -26.2041, lng: 28.0473 };
const sheet = testChromeLayout({ layout: "sheet" });
const panel = testChromeLayout({ layout: "panel" });

function adapterAtZoom(zoom: number): FakeMapAdapter {
  const adapter = new FakeMapAdapter();
  adapter.setView({ zoom, center: { lat: -33.9, lng: 18.4 } });
  return adapter;
}

function mapOf(adapter: FakeMapAdapter, label?: string) {
  return testMapContext({ adapter, view: adapter.getView(), label });
}

type Props = Partial<ComponentProps<typeof MapReadout>>;

const part = (props: Props = {}) => (
  <MapReadout units="metric" latlng={null} {...props} />
);

function renderReadout(props: Props = {}, layout = panel, zoom = 12.4) {
  return renderChrome(part(props), {
    map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW, zoom } }),
    layout,
  });
}

const image = () => screen.getByRole("img");
const element = () =>
  screen.getByTestId("map-readout").parentElement as ReadoutElement;

describe("MapReadout", () => {
  it("draws the readout in the commit it is drawn in, with a host that makes no box", () => {
    renderReadout({ latlng: LATLNG });

    expect(element().localName).toMatch(/^mapcairn-readout-/);
    expect(element().className).toBe(elementHost);
    expect(screen.getByTestId("map-readout")).toContainElement(image());
    expect(screen.getByTestId("map-readout")).toContainElement(
      screen.getByText(formatLatLng(LATLNG)),
    );
  });

  it("draws nothing on a server, and no style attribute", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <MapContext.Provider value={testMapContext()}>
          {part({ latlng: LATLNG })}
        </MapContext.Provider>
      </ServicesProvider>,
    );

    expect(html).not.toContain("map-readout");
    expect(html).not.toMatch(/style=/);
  });

  it("names its landmark from the catalogue, with the map's label", () => {
    const { services } = renderChrome(part(), {
      map: testMapContext({ label: "Pine" }),
    });

    expect(
      screen.getByRole("region", { name: "Map scale (Pine)" }),
    ).toBeInTheDocument();
    expect(services.fakes.messages.calls).toContainEqual({
      key: "chrome.readout.label",
      params: {},
    });
  });

  it("measures the same map again when its view changes, and follows the units", () => {
    const adapter = adapterAtZoom(12);
    const { rerenderChrome } = renderChrome(part(), { map: mapOf(adapter) });
    const before = image().getAttribute("aria-label");

    adapter.setView({ zoom: 6 });
    rerenderChrome(part(), { map: mapOf(adapter) });
    const zoomedOut = image().getAttribute("aria-label");
    rerenderChrome(part({ units: "imperial" }));

    expect(zoomedOut).not.toBe(before);
    expect(image().getAttribute("aria-label")).not.toBe(zoomedOut);
    expect(image().textContent).toMatch(/\b(ft|mi)\b/);
  });

  it("draws no scale bar while there is no map", () => {
    renderChrome(part(), { map: testMapContext({ adapter: null }) });

    expect(screen.queryByRole("img")).toBeNull();
  });

  it.each([
    ["in the side panel layout", panel, undefined, true],
    ["not in the sheet layout", sheet, undefined, false],
    ["when told to, even in the sheet layout", sheet, true, true],
    [
      "not when told not to, even in the side panel layout",
      panel,
      false,
      false,
    ],
  ])("shows the zoom %s", (_name, layout, showZoom, shown) => {
    renderReadout({ latlng: LATLNG, showZoom }, layout);

    expect(screen.queryByText("z 12.4") !== null).toBe(shown);
    expect(screen.getByText(formatLatLng(LATLNG))).toBeInTheDocument();
  });

  it("follows zoom changes", () => {
    const { rerenderChrome } = renderReadout();

    rerenderChrome(part(), {
      map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW, zoom: 13 } }),
    });

    expect(screen.queryByText("z 12.4")).toBeNull();
    expect(screen.getByText("z 13")).toBeInTheDocument();
  });

  it("hands over the zoom for the fade, even where the zoom is not shown", () => {
    vi.useFakeTimers();
    const adapter = adapterAtZoom(12);
    const { rerenderChrome } = renderChrome(part(), {
      map: mapOf(adapter),
      layout: sheet,
    });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(image()).toHaveAttribute("data-idle", "true");

    adapter.setView({ zoom: 13 });
    rerenderChrome(part(), { map: mapOf(adapter) });

    expect(image()).toHaveAttribute("data-idle", "false");
  });

  it("hands over the map's host, so keyboard focus on it keeps the bar", () => {
    vi.useFakeTimers();
    const host = document.createElement("section");
    Object.defineProperty(host, "matches", {
      value: (selector: string) => selector === ":focus-visible",
    });
    document.body.append(host);
    renderChrome(part(), { map: testMapContext({ hostElement: host }) });

    host.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS * 3);

    expect(image()).toHaveAttribute("data-idle", "false");
    host.remove();
  });

  it("hands over the preference for reduced motion", () => {
    vi.useFakeTimers();
    const { services } = renderChrome(part());
    act(() => {
      services.fakes.preferences.set({ reducedMotion: true });
    });

    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS * 3);

    expect(image()).toHaveAttribute("data-idle", "false");
  });

  it("hands over what to call when the pointer leaves", () => {
    const onCursorLeave = vi.fn();
    renderReadout({ onCursorLeave });

    screen
      .getByTestId("map-readout")
      .dispatchEvent(
        new PointerEvent("pointerleave", { relatedTarget: document.body }),
      );

    expect(onCursorLeave).toHaveBeenCalledOnce();
  });
});
