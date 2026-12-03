// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FakeMapAdapter,
  FakeMessageCatalogue,
  formatLatLng,
} from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MapContext, useMap } from "../../host";
import { landmarkName } from "../../host/useLandmarkName";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider, useMessages, usePreferences } from "../../services";
import { renderChrome, testMapContext } from "../MapChrome/chromeTestHarness";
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

function adapterAtZoom(zoom: number): FakeMapAdapter {
  const adapter = new FakeMapAdapter();
  adapter.setView({ zoom, center: { lat: -33.9, lng: 18.4 } });
  return adapter;
}

function mapOf(adapter: FakeMapAdapter, label?: string) {
  return testMapContext({ adapter, view: adapter.getView(), label });
}

type Props = Partial<ComponentProps<typeof MapReadout>>;

/** Reads what the mount reads and hands the readout its words and its map. */
function Wired(props: Props) {
  const messages = useMessages();
  const { adapter, view, hostElement, label } = useMap();
  return (
    <MapReadout
      messages={messages}
      landmarkName={landmarkName(messages, "chrome.readout.label", label)}
      adapter={adapter}
      view={view}
      hostElement={hostElement}
      reducedMotion={usePreferences().reducedMotion}
      units="metric"
      latlng={null}
      showZoom={false}
      {...props}
    />
  );
}

const part = (props: Props = {}) => <Wired {...props} />;

function renderReadout(props: Props = {}, zoom = 12.4) {
  return renderChrome(part({ showZoom: true, ...props }), {
    map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW, zoom } }),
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

  it("needs no context: it words and measures with what it is given", async () => {
    const adapter = adapterAtZoom(12);
    const messages = new FakeMessageCatalogue({
      overrides: { "chrome.readout.label": "Skaal" },
    });
    render(
      <MapReadout
        messages={messages}
        landmarkName="Skaal"
        adapter={adapter}
        view={adapter.getView()}
        hostElement={null}
        reducedMotion={false}
        units="imperial"
        latlng={LATLNG}
        showZoom
      />,
    );

    expect(await screen.findByRole("region", { name: "Skaal" })).toBeTruthy();
    expect(image().textContent).toMatch(/\b(ft|mi)\b/);
    expect(screen.getByText(formatLatLng(LATLNG))).toBeInTheDocument();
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
    ["when told to", true],
    ["not when told not to", false],
  ])("shows the zoom %s", (_name, showZoom) => {
    renderReadout({ latlng: LATLNG, showZoom });

    expect(screen.queryByText("z 12.4") !== null).toBe(showZoom);
    expect(screen.getByText(formatLatLng(LATLNG))).toBeInTheDocument();
  });

  it("follows zoom changes", () => {
    const { rerenderChrome } = renderReadout();

    rerenderChrome(part({ showZoom: true }), {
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
