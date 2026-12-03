// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMapAdapter,
  FakeSearchProvider,
  type ReadingDirection,
  type Services,
} from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  testChromeLayout,
  testMapContext,
} from "../../chrome/MapChrome/chromeTestHarness";
import type { MapContextValue } from "../../host";
import { ServicesProvider } from "../../services";
import { StandInsContext } from "../../services/standIns";
import { createFreeCentreReader } from "./freeCentreTarget";
import {
  directionsServicesOf,
  useDirectionsServiceReads,
} from "./useDirectionsServices";

/** Reads the Directions services under the providers the services give, and the map it is told of. */
function read(
  services = createFakeServices(),
  standIns: ReadonlySet<keyof Services> = new Set(),
  map: Pick<MapContextValue, "adapter" | "view"> = testMapContext(),
  direction: ReadingDirection = "ltr",
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>
      <StandInsContext.Provider value={standIns}>
        {children}
      </StandInsContext.Provider>
    </ServicesProvider>
  );
  const geometry = testChromeLayout();
  return renderHook(
    () =>
      directionsServicesOf(
        useDirectionsServiceReads(),
        createFreeCentreReader().read(geometry, map, direction),
        direction,
      ),
    { wrapper },
  ).result.current;
}

describe("useDirectionsServiceReads with directionsServicesOf", () => {
  it("hands the panel the unit the person chose", () => {
    const services = createFakeServices();
    services.settings.set({ units: "imperial" });

    expect(read(services).units).toBe("imperial");
    expect(read().units).toBe("metric");
  });

  it("hands the panel whether the device asks for reduced motion", () => {
    const calm = createFakeServices();
    calm.fakes.preferences.set({ reducedMotion: true });
    const lively = createFakeServices();
    lively.fakes.preferences.set({ reducedMotion: false });

    expect(read(calm).reducedMotion).toBe(true);
    expect(read(lively).reducedMotion).toBe(false);
  });

  it("offers place search unless its port only stands in", () => {
    expect(read().hasPlaceSearch).toBe(true);
    expect(read(undefined, new Set(["search"])).hasPlaceSearch).toBe(false);
  });

  it("hands the panel the search provider, the reading direction and a centre", () => {
    const services = createFakeServices();
    const services2 = read(services);

    expect(services2.searchProvider).toBeInstanceOf(FakeSearchProvider);
    expect(services2.direction).toBe("ltr");
    expect(services2.centre).toBeDefined();
    expect(read(undefined, undefined, undefined, "rtl").direction).toBe("rtl");
  });

  it("reads the centre from the map it is told of, and from none before there is one", () => {
    const adapter = new FakeMapAdapter();
    const place = { lat: -33.9, lng: 18.4 };
    vi.spyOn(adapter, "unproject").mockReturnValue(place);

    expect(
      read(undefined, undefined, testMapContext({ adapter })).centre(),
    ).toBe(place);
    expect(
      read(undefined, undefined, testMapContext({ adapter: null })).centre(),
    ).toBeNull();
  });
});

describe("directionsServicesOf", () => {
  it("joins what the services say to the centre of the free map and the page's direction", () => {
    const adapter = new FakeMapAdapter();
    const reads = {
      units: "imperial",
      reducedMotion: true,
      searchProvider: new FakeSearchProvider(),
      hasPlaceSearch: false,
    } as const;
    const panel = testChromeLayout({
      layout: "panel",
      viewport: { width: 1000, height: 600 },
      panelEdge: 400,
    });

    const services = directionsServicesOf(
      reads,
      createFreeCentreReader().read(
        panel,
        { adapter, view: testMapContext().view },
        "rtl",
      ),
      "rtl",
    );

    expect(services).toMatchObject({ ...reads, direction: "rtl" });
    expect(services.centre()).toEqual(adapter.unproject({ x: 300, y: 300 }));
  });
});
