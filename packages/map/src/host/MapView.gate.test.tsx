// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { createElement, type ReactNode, useEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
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
  const { MeasureToolbar } = await import("../tools/MeasureToolbar");
  const { useDraw, useMeasure } = await import("../tools/sessionHooksHarness");
  const { DrawToolbar } = await import("../tools/DrawToolbar");
  const { createFocusTargets } = await import("../chrome/focusTargets");
  const { MapView } = await import("./MapView");
  const { privateElements } = await import("../lit/privateElements");
  const { ELEMENTS_LOAD_TIMEOUT_MS } = await import("./useWaitedTooLong");
  const adapters: unknown[] = [];
  const services = core.createFakeServices({
    createMapAdapter: core.createFakeMapAdapterFactory((adapter) => {
      adapters.push(adapter);
    }),
  });
  const { measureToolbarContent } = await import(
    "../tools/MeasureToolbar/measureToolbarContent"
  );
  const { drawToolbarContent } = await import(
    "../tools/DrawToolbar/drawToolbarContent"
  );
  const focus = createFocusTargets(() => undefined);
  const messages = core.createMessageCatalogue(
    "en-GB",
    core.EN_GB_CATALOGUE,
    core.EN_GB_CATALOGUE,
  );
  function Toolbar() {
    return (
      <MeasureToolbar
        content={measureToolbarContent(messages, "Measurement")}
        direction="ltr"
        measure={useMeasure("metric")}
        onAddPointAtCentre={() => undefined}
        onDone={() => undefined}
      />
    );
  }
  function Draw() {
    return (
      <DrawToolbar
        focus={focus}
        content={drawToolbarContent(messages, "Drawing")}
        messages={messages}
        direction="ltr"
        draw={useDraw({
          units: "metric",
          active: true,
          getAdapter: () => null,
        })}
        onDone={() => undefined}
        onOpenShapes={() => undefined}
      />
    );
  }
  /** A tool that opens when asked, as the draw tool does from the map's chrome. */
  function DrawOpener() {
    const [open, setOpen] = useState(false);
    return open ? (
      <Draw />
    ) : (
      <button type="button" onClick={() => setOpen(true)}>
        Open Draw
      </button>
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
    DrawOpener,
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

/**
 * Puts a server's markup of a map view, with a draw tool the page can open, in
 * the document and hydrates it while the interface has not loaded.
 */
async function hydratedColdPage() {
  const cold = await coldPage();
  const onEngineError = vi.fn();
  const tree = cold.page(
    <cold.MapView
      initialView={VIEW}
      basemap={cold.basemap}
      onEngineError={onEngineError}
      chrome={(map) => (
        <>
          {map}
          <cold.DrawOpener />
        </>
      )}
    />,
  );
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(tree);
  const served = container.querySelector("[data-map-host]");
  const mismatch = vi.fn();
  const root = await act(async () =>
    hydrateRoot(
      container,
      createElement(() => tree),
      { onRecoverableError: mismatch },
    ),
  );
  return {
    cold,
    served,
    mismatch,
    onEngineError,
    host: () => container.querySelector("[data-map-host]"),
    close: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("a map view a server has drawn, before its interface has loaded", () => {
  afterEach(() => {
    vi.doUnmock("../lit/privateElements");
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("keeps its working map while the load only stalls, and shows the controls when it arrives", async () => {
    vi.useFakeTimers();
    const page = await hydratedColdPage();
    act(() => screen.getByRole("button", { name: "Open Draw" }).click());

    await act(() => vi.advanceTimersByTimeAsync(page.cold.bound * 4));

    expect(page.host()).toBe(page.served);
    expect(page.onEngineError).not.toHaveBeenCalled();
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(page.cold.adapters[0]).toHaveProperty("destroyed", false);
    expect(screen.queryByRole("radio")).toBeNull();

    await page.cold.load();

    expect(screen.getByRole("radio", { name: "Point" })).toBeInTheDocument();
    expect(page.cold.adapters).toHaveLength(1);
    page.close();
  });

  it("keeps the server's map region and chrome and hydrates them as they are", async () => {
    const page = await hydratedColdPage();

    expect(page.served).not.toBeNull();
    expect(page.host()).toBe(page.served);
    expect(
      screen.getByRole("button", { name: "Open Draw" }),
    ).toBeInTheDocument();
    expect(page.mismatch).not.toHaveBeenCalled();
    expect(page.cold.adapters).toHaveLength(1);

    await page.cold.load();

    expect(page.host()).toBe(page.served);
    expect(page.cold.adapters).toHaveLength(1);
    page.close();
  });

  it("draws a tool opened before the load once it has loaded, with focus on its chosen shape type", async () => {
    const page = await hydratedColdPage();

    act(() => screen.getByRole("button", { name: "Open Draw" }).click());
    expect(screen.queryByTestId("draw-toolbar")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();

    await page.cold.load();

    expect(screen.getByRole("radio", { name: "Point" })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("radio", { checked: true }),
      ),
    );
    page.close();
  });

  it("replaces what it had drawn with the notice, said once, when the load fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = await hydratedColdPage();
    const [engine] = page.cold.adapters;

    await page.cold.fail();

    expect(screen.queryByRole("button", { name: "Open Draw" })).toBeNull();
    expect(screen.getByRole("region", { name: "Map" })).toHaveTextContent(
      NOTICE,
    );
    expect(assertive()).toHaveTextContent(NOTICE);
    expect(page.onEngineError).toHaveBeenCalledTimes(1);
    expect(engine).toHaveProperty("destroyed", true);
    page.close();
  });

  it("moves focus to the notice when the notice takes away what had it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = await hydratedColdPage();
    screen.getByRole("button", { name: "Open Draw" }).focus();

    await page.cold.fail();

    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: "Map" }),
    );
    page.close();
  });

  it("moves no focus when the person was not in what the notice takes away", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = await hydratedColdPage();
    act(() => (document.activeElement as HTMLElement | null)?.blur());

    await page.cold.fail();

    expect(document.activeElement).toBe(document.body);
    page.close();
  });
});
