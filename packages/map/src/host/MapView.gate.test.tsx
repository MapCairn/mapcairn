// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const VIEW = { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 };
const NOTICE = EN_GB_CATALOGUE["app.banner.engineFailed"];

/**
 * A page that has not loaded the interface's private elements yet. Each test
 * imports the map afresh, over a definition that loads when the test says so,
 * fails, or never settles.
 */
async function coldPage() {
  vi.resetModules();
  let release: () => void = () => undefined;
  let refuse: (reason: Error) => void = () => undefined;
  const gate = new Promise<void>((resolve, reject) => {
    release = resolve;
    refuse = reject;
  });
  vi.doMock("../lit/privateElements", async (importOriginal) => {
    const original =
      await importOriginal<typeof import("../lit/privateElements")>();
    const { createLazyDefinition } = await import("../lit/lazyDefinition");
    return {
      ...original,
      privateElements: createLazyDefinition(async () => {
        await gate;
        return (await import("../lit/elements")).definePrivateElements();
      }),
    };
  });
  const core = await import("@mapcairn/core");
  const { ServicesProvider } = await import("../services");
  const { LiveRegionProvider } = await import("../ui/LiveRegion");
  const { Leaf } = await import("../lit/Leaf");
  const { measureToolbarPart } = await import(
    "../tools/MeasureToolbar/measureToolbarPart"
  );
  const { useMeasure } = await import("../tools/sessionHooksHarness");
  const { MapView } = await import("./MapView");
  const { privateElements } = await import("../lit/privateElements");
  const { ELEMENTS_LOAD_TIMEOUT_MS } = await import("./waitLimit");
  const adapters: unknown[] = [];
  const services = core.createFakeServices({
    createMapAdapter: core.createFakeMapAdapterFactory((adapter) => {
      adapters.push(adapter);
    }),
  });
  const { measureToolbarContent } = await import(
    "../tools/MeasureToolbar/measureToolbarContent"
  );
  const messages = core.createMessageCatalogue(
    "en-GB",
    core.EN_GB_CATALOGUE,
    core.EN_GB_CATALOGUE,
  );
  function Toolbar() {
    return (
      <Leaf
        part={measureToolbarPart}
        props={{
          content: measureToolbarContent(messages, "Measurement"),
          direction: "ltr",
          measure: useMeasure("metric"),
          onAddPointAtCentre: () => undefined,
          onDone: () => undefined,
        }}
      />
    );
  }
  const page = (view: ReactNode) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>{view}</LiveRegionProvider>
    </ServicesProvider>
  );
  return {
    adapters,
    page,
    MapView,
    Toolbar,
    basemap: core.FAKE_RASTER_BASEMAP,
    CoreEngineError: core.MapEngineError,
    bound: ELEMENTS_LOAD_TIMEOUT_MS,
    load: async () => {
      release();
      await act(() => privateElements.define());
    },
    fail: async () => {
      refuse(new Error("offline"));
      await act(() => privateElements.define());
    },
  };
}

const assertive = () => screen.getByTestId("live-region-assertive");

/**
 * How long the first import of the map's modules may take on a busy machine.
 * That import transforms the whole interface, and it is by far the slowest step
 * in this file: once it is done, a test imports the map again in milliseconds.
 */
const FIRST_IMPORT_TIMEOUT_MS = 60_000;

// Pay for the first import here, not in whichever test runs first, so the
// tests below measure only what they set out to prove.
beforeAll(async () => {
  await coldPage();
  vi.doUnmock("../lit/privateElements");
}, FIRST_IMPORT_TIMEOUT_MS);

describe("a map view before its interface has loaded", () => {
  afterEach(() => {
    vi.doUnmock("../lit/privateElements");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("draws nothing and starts no engine, then draws the whole interface at once", async () => {
    const cold = await coldPage();
    const chrome = vi.fn((map: ReactNode) => (
      <>
        {map}
        <cold.Toolbar />
      </>
    ));
    const view = render(
      cold.page(
        <cold.MapView
          initialView={VIEW}
          basemap={cold.basemap}
          chrome={chrome}
        />,
      ),
    );
    expect(view.container.querySelector("[data-map-host]")).toBeNull();
    expect(chrome).not.toHaveBeenCalled();
    expect(cold.adapters).toHaveLength(0);

    await cold.load();

    expect(screen.getByRole("region", { name: "Map" })).toBeInTheDocument();
    expect(cold.adapters).toHaveLength(1);
    // The toolbar's own mount effect found the control's buttons drawn.
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: "Distance" }),
    );
  });

  it("says once, visibly and aloud, that the map could not start when the load fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cold = await coldPage();
    const onEngineError = vi.fn();
    const chrome = vi.fn((map: ReactNode) => map);
    const element = (
      <cold.MapView
        id="map-region"
        testId="map-host"
        initialView={VIEW}
        basemap={cold.basemap}
        chrome={chrome}
        onEngineError={(error, basemap) => onEngineError(error, basemap)}
      />
    );
    const view = render(cold.page(element));

    await cold.fail();
    view.rerender(cold.page(element));

    const region = screen.getByRole("region", { name: "Map" });
    expect(region).toHaveTextContent(NOTICE);
    expect(region).toBeVisible();
    expect(region.id).toBe("map-region");
    expect(region).toHaveAttribute("data-testid", "map-host");
    expect(region).toHaveAttribute("data-state", "error");
    expect(region.getAttribute("tabindex")).toBe("-1");
    expect(assertive()).toHaveTextContent(NOTICE);
    // One announcement and no second live region saying the same.
    expect(region.querySelector("[aria-live], [role=alert]")).toBeNull();
    expect(onEngineError).toHaveBeenCalledExactlyOnceWith(
      expect.any(cold.CoreEngineError),
      cold.basemap,
    );
    // Not `load-failed`, which is about the engine and its basemap.
    expect(onEngineError.mock.calls[0]?.[0]).toMatchObject({
      reason: "interface-load-failed",
    });
    expect(chrome).not.toHaveBeenCalled();
    expect(cold.adapters).toHaveLength(0);
  });

  it("tells its caller as the notice mounts, so a placeholder can go in the same pass", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cold = await coldPage();
    await cold.fail();
    const order: string[] = [];
    function EarlierPassiveEffect() {
      useEffect(() => {
        order.push("passive effect");
      }, []);
      return null;
    }

    render(
      cold.page(
        <>
          <EarlierPassiveEffect />
          <cold.MapView
            initialView={VIEW}
            basemap={cold.basemap}
            onEngineError={() => order.push("told")}
          />
        </>,
      ),
    );

    expect(order).toEqual(["told", "passive effect"]);
  });

  it("names the map the failure is about, when the page has more than one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cold = await coldPage();
    render(
      cold.page(
        <cold.MapView initialView={VIEW} basemap={cold.basemap} label="Pine" />,
      ),
    );

    await cold.fail();

    expect(
      screen.getByRole("region", { name: "Map (Pine)" }),
    ).toHaveTextContent(NOTICE);
    expect(assertive()).toHaveTextContent(`Pine: ${NOTICE}`);
  });

  it("stops counting once the load has arrived", async () => {
    vi.useFakeTimers();
    const cold = await coldPage();
    const onEngineError = vi.fn();
    render(
      cold.page(
        <cold.MapView
          initialView={VIEW}
          basemap={cold.basemap}
          onEngineError={onEngineError}
        />,
      ),
    );
    await act(() => vi.advanceTimersByTimeAsync(cold.bound - 1));

    await cold.load();
    await act(() => vi.advanceTimersByTimeAsync(cold.bound));

    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(onEngineError).not.toHaveBeenCalled();
    expect(cold.adapters).toHaveLength(1);
  });

  it("does not wait in silence for a load that never settles", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cold = await coldPage();
    const onEngineError = vi.fn();
    render(
      cold.page(
        <cold.MapView
          initialView={VIEW}
          basemap={cold.basemap}
          onEngineError={onEngineError}
        />,
      ),
    );

    await act(() => vi.advanceTimersByTimeAsync(cold.bound - 1));
    expect(screen.queryByRole("region", { name: "Map" })).toBeNull();
    expect(onEngineError).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(screen.getByRole("region", { name: "Map" })).toHaveTextContent(
      NOTICE,
    );
    expect(assertive()).toHaveTextContent(NOTICE);
    expect(onEngineError).toHaveBeenCalledTimes(1);

    // What the view has said stays true when the part arrives after all.
    await cold.load();

    expect(screen.getByRole("region", { name: "Map" })).toHaveTextContent(
      NOTICE,
    );
    expect(cold.adapters).toHaveLength(0);
  });
});
