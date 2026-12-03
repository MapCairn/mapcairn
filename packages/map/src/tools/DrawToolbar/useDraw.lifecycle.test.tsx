// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  encodeShapes,
  FakeMapAdapter,
  FakeMapHost,
  type LatLng,
  type UnitSystem,
} from "@mapcairn/core";
import { act, renderHook, screen } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { useDraw } from "../sessionHooksHarness";
import { DRAW_ANNOUNCE_DELAY_MS } from "./useDraw";

const CENTRE: LatLng = { lat: 48.8566, lng: 2.3522 };
const p = (lng: number, lat: number): LatLng => ({ lat, lng });
const TRIANGLE = [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)];

const OPTIONS = {
  basemap: {
    id: "x",
    name: "X",
    source: { kind: "vector", styleUrl: "https://x.test/style" },
    minZoom: 0,
    maxZoom: 20,
    thumbnail: "",
    attribution: [],
    appearance: "light",
  } as const,
  reducedMotion: true,
  view: { center: CENTRE, zoom: 14, bearing: 0 },
};

async function setup(options: {
  strict?: boolean;
  units?: UnitSystem;
  linked?: boolean;
}) {
  const services = createFakeServices();
  if (options.linked) {
    services.fakes.url.write({
      shapes:
        encodeShapes([
          {
            id: "a",
            kind: "polygon",
            label: "x",
            done: true,
            vertices: TRIANGLE,
          },
        ]) ?? "",
    });
  }
  const adapter = new FakeMapAdapter();
  await adapter.mount(new FakeMapHost(), OPTIONS);
  const Strict = options.strict
    ? StrictMode
    : ({ children }: { children: ReactNode }) => children;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Strict>
      <ServicesProvider services={services}>
        <LiveRegionProvider messages={services.messages}>
          {children}
        </LiveRegionProvider>
      </ServicesProvider>
    </Strict>
  );
  const view = renderHook(
    ({ units }: { units: UnitSystem }) =>
      useDraw({ units, active: true, getAdapter: () => adapter }),
    { wrapper, initialProps: { units: options.units ?? "metric" } },
  );
  return { ...view, services, adapter };
}

const polite = () => screen.getByTestId("live-region-polite").textContent;

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("useDraw as a reader of the draw session", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces the shapes a link carried once, even when React mounts it twice", async () => {
    const view = await setup({ strict: true, linked: true });
    await advance(DRAW_ANNOUNCE_DELAY_MS);
    expect(polite()).toBe("1 shape loaded from the link.");
    // The live region only shows the last text, so count the times the
    // announcer was asked to word it.
    const asked = view.services.fakes.messages.calls.filter(
      (call) => call.key === "draw.loaded",
    );
    expect(asked).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops an announcement still waiting when it unmounts", async () => {
    const view = await setup({ linked: true });
    view.unmount();
    await advance(DRAW_ANNOUNCE_DELAY_MS);
    expect(
      view.services.fakes.messages.calls.filter(
        (call) => call.key === "draw.loaded",
      ),
    ).toHaveLength(0);
  });

  it("aborts a file picker that is open when it unmounts", async () => {
    const view = await setup({});
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = view.result.current.importFile();
    });
    expect(view.services.fakes.fileOpener.waiting).toBe(true);
    view.unmount();
    expect(await done).toBeNull();
    expect(view.services.fakes.fileOpener.waiting).toBe(false);
  });

  it("hands out the same functions on every render", async () => {
    const view = await setup({});
    const first = view.result.current;
    act(() => first.addPoint(TRIANGLE[0] as LatLng));
    view.rerender({ units: "imperial" });
    const second = view.result.current;
    for (const name of [
      "addPoint",
      "finish",
      "undo",
      "onMapClick",
      "onHandleDrag",
      "keyCommand",
      "exportGeoJson",
      "importFile",
      "setWktAxisOrder",
    ] as const) {
      expect(second[name]).toBe(first[name]);
    }
  });

  it("words the measure and the announcement in the units of the latest render", async () => {
    const view = await setup({});
    for (const point of TRIANGLE) {
      act(() => view.result.current.addPoint(point));
    }
    const metric = view.result.current.measure;
    await advance(DRAW_ANNOUNCE_DELAY_MS);
    const metricSpoken = polite();
    view.rerender({ units: "imperial" });
    expect(view.result.current.measure).not.toBe(metric);
    act(() => view.result.current.addPoint(p(2.34, 48.86)));
    await advance(DRAW_ANNOUNCE_DELAY_MS);
    expect(polite()).toMatch(/^Point 4 added to Polygon 1\./);
    expect(polite()).not.toBe(metricSpoken);
    expect(polite()).not.toMatch(/hectares|kilometres/);
  });

  it("works out the status, the handles and the issue from the session's state", async () => {
    const view = await setup({});
    expect(view.result.current.status).toBe("Nothing drawn yet");
    for (const point of TRIANGLE) {
      act(() => view.result.current.addPoint(point));
    }
    expect(view.result.current.status).toBe("Polygon 1, 3 points");
    expect(view.result.current.handles).toHaveLength(3);
    act(() => view.result.current.finish());
    expect(view.result.current.status).toBe("Polygon 1");
    expect(view.result.current.canUndo).toBe(true);
    expect(view.result.current.issue).toBeNull();
  });
});
