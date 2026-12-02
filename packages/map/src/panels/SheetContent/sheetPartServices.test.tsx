// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  FakeMapAdapter,
  type Services,
} from "@mapcairn/core";
import { act, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { testMapContext } from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { ServicesProvider, useBasemapAvailability } from "../../services";
import { StandInsContext } from "../../services/standIns";
import {
  type SheetPartServices,
  useSheetPartServices,
} from "./sheetPartServices";

/** Reads the services as the sheet's parts take them, under the providers a map gives. */
function read(options: {
  readonly services?: ReturnType<typeof createFakeServices>;
  readonly standIns?: ReadonlySet<keyof Services>;
  readonly adapter?: FakeMapAdapter | null;
  readonly withMap?: boolean;
}): SheetPartServices {
  const {
    services = createFakeServices(),
    standIns = new Set(),
    adapter = new FakeMapAdapter(),
    withMap = true,
  } = options;
  let result: SheetPartServices | undefined;
  function Probe() {
    result = useSheetPartServices();
    return null;
  }
  const inMap = (ui: ReactNode) =>
    withMap ? (
      <MapContext.Provider value={testMapContext({ adapter })}>
        {ui}
      </MapContext.Provider>
    ) : (
      ui
    );
  render(
    <ServicesProvider services={services}>
      <StandInsContext.Provider value={standIns}>
        {inMap(<Probe />)}
      </StandInsContext.Provider>
    </ServicesProvider>,
  );
  return result as SheetPartServices;
}

describe("useSheetPartServices", () => {
  it("hands the basemap picker the catalogue and clears what is marked unavailable", () => {
    const services = createFakeServices();
    const { basemap } = read({ services });

    expect(basemap.catalogue).toBe(BUILT_IN_BASEMAP_CATALOGUE);
    expect(basemap.unavailable.size).toBe(0);
    expect(() => basemap.clearUnavailable()).not.toThrow();
  });

  it("lets the picker clear every basemap that is marked unavailable", () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ServicesProvider services={createFakeServices()}>
        {children}
      </ServicesProvider>
    );
    const { result } = renderHook(
      () => ({
        parts: useSheetPartServices(),
        availability: useBasemapAvailability(),
      }),
      { wrapper },
    );
    act(() => result.current.availability.markUnavailable("osm"));
    expect(result.current.parts.basemap.unavailable.has("osm")).toBe(true);

    act(() => result.current.parts.basemap.clearUnavailable());

    expect(result.current.parts.basemap.unavailable.size).toBe(0);
  });

  it("offers Copy and the lookup unless their ports only stand in", () => {
    const real = read({}).pin;
    expect(real.canCopy).toBe(true);
    expect(real.canLookUp).toBe(true);

    const clipboard = read({ standIns: new Set(["clipboard"]) }).pin;
    expect(clipboard.canCopy).toBe(false);
    expect(clipboard.canLookUp).toBe(true);

    const search = read({ standIns: new Set(["search"]) }).pin;
    expect(search.canCopy).toBe(true);
    expect(search.canLookUp).toBe(false);
  });

  it("hands Help the device's pointer and Settings its own, with no languages when the host offers none", () => {
    const touch = createFakeServices();
    touch.fakes.preferences.set({ finePointer: false });
    const mouse = createFakeServices();
    mouse.fakes.preferences.set({ finePointer: true });

    const onTouch = read({ services: touch });
    const onMouse = read({ services: mouse });

    expect(onTouch.help.finePointer).toBe(false);
    expect(onTouch.settings.finePointer).toBe(false);
    expect(onMouse.help.finePointer).toBe(true);
    expect(onMouse.settings.finePointer).toBe(true);
    expect(onTouch.settings.offered).toEqual([]);
    expect(onTouch.settings.persistent).toBe(touch.settings.persistent);
  });

  it("hands the Save image section the map's engine, or none outside a map", () => {
    const adapter = new FakeMapAdapter();

    expect(read({ adapter }).export.map).toBe(adapter);
    expect(read({ withMap: false }).export.map).toBeNull();
  });
});
