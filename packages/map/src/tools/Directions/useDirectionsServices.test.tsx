// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeSearchProvider,
  type Services,
} from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  testChromeLayout,
  testMapContext,
} from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { ServicesProvider } from "../../services";
import { StandInsContext } from "../../services/standIns";
import { useDirectionsServices } from "./useDirectionsServices";

/** Reads the Directions services under the providers a map gives. */
function read(
  services = createFakeServices(),
  standIns: ReadonlySet<keyof Services> = new Set(),
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>
      <StandInsContext.Provider value={standIns}>
        <MapContext.Provider value={testMapContext()}>
          {children}
        </MapContext.Provider>
      </StandInsContext.Provider>
    </ServicesProvider>
  );
  const geometry = testChromeLayout();
  return renderHook(() => useDirectionsServices(geometry), { wrapper }).result
    .current;
}

describe("useDirectionsServices", () => {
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
  });
});
