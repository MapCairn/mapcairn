// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FAKE_VECTOR_BASEMAP,
  type ViewState,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ServicesProvider } from "../../services";
import { MapView } from "../MapView";
import { MapOverlayLayer } from ".";
import { screenRadiusForMetres } from "./geometry";

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };

describe("screenRadiusForMetres", () => {
  it("divides the distance by the ground resolution", () => {
    expect(screenRadiusForMetres(100, 2)).toBe(50);
  });

  it("never returns less than the minimum", () => {
    expect(screenRadiusForMetres(1, 10, 8)).toBe(8);
    expect(screenRadiusForMetres(1000, 10, 8)).toBe(100);
  });

  it("returns the minimum for a resolution or distance that makes no sense", () => {
    expect(screenRadiusForMetres(100, 0, 3)).toBe(3);
    expect(screenRadiusForMetres(100, Number.NaN)).toBe(0);
    expect(screenRadiusForMetres(-5, 1, 2)).toBe(2);
    expect(screenRadiusForMetres(Number.POSITIVE_INFINITY, 1)).toBe(0);
  });
});

describe("MapOverlayLayer", () => {
  it("is one SVG layer hidden from assistive technology", async () => {
    render(
      <ServicesProvider services={createFakeServices()}>
        <MapView initialView={VIEW} basemap={FAKE_VECTOR_BASEMAP} testId="map">
          <MapOverlayLayer testId="overlays">
            <circle data-testid="mark" r={1} />
          </MapOverlayLayer>
        </MapView>
      </ServicesProvider>,
    );
    const layer = await screen.findByTestId("overlays");
    expect(layer).toHaveAttribute("aria-hidden", "true");
    expect(layer.querySelectorAll("svg")).toHaveLength(1);
    expect(layer).toContainElement(screen.getByTestId("mark"));
    expect(screen.getByTestId("map").contains(layer)).toBe(true);
  });

  it("server-renders empty, with no style attributes", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <MapView initialView={VIEW} basemap={FAKE_VECTOR_BASEMAP}>
          <MapOverlayLayer />
        </MapView>
      </ServicesProvider>,
    );
    expect(html).toMatch(/aria-hidden="true"/);
    expect(html).not.toMatch(/style=/);
  });
});
