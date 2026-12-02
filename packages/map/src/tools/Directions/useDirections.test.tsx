// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type Services } from "@mapcairn/core";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ServicesProvider } from "../../services";
import { createDirectionsSession } from "./directionsSession";
import { useDirectionsOf } from "./useDirections";

function setup(overrides: Partial<Services> = {}) {
  const services = createFakeServices(overrides);
  const session = createDirectionsSession({
    provider: () => services.routing,
    announce: () => () => undefined,
    units: () => "metric",
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  );
  return {
    session,
    ...renderHook(() => useDirectionsOf(session), { wrapper }),
  };
}

describe("useDirectionsOf", () => {
  it("is available when the host provides a routing service", () => {
    expect(setup().result.current.available).toBe(true);
  });

  it("is unavailable without one", () => {
    expect(setup({ routing: undefined }).result.current.available).toBe(false);
  });

  it("shows what the session holds as it changes", () => {
    const { result, session } = setup();

    act(() => session.addStop({ lat: 1, lng: 2 }, "Paris"));

    expect(result.current.stops).toHaveLength(1);
    expect(result.current.stops[0]?.label).toBe("Paris");
  });
});
