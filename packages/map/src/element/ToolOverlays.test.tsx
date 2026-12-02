// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ChromeLayoutProvider } from "../chrome/layoutContext";
import {
  testChromeLayout,
  testMapContext,
} from "../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../host";
import { privateElements } from "../lit/privateElements";
import { ToolOverlays, type ToolOverlaysProps } from "./ToolOverlays";

beforeAll(async () => {
  await privateElements.define();
});

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

const NOTHING: ToolOverlaysProps = {
  accuracy: null,
  measure: null,
  directions: { stops: [], showCrosshair: false },
  pin: null,
};

function renderOverlays(
  props: Partial<ToolOverlaysProps>,
  options: { readonly adapter?: FakeMapAdapter | null } = {},
) {
  const adapter = options.adapter === undefined ? new FakeMapAdapter() : null;
  return render(
    <ChromeLayoutProvider
      value={testChromeLayout({ viewport: { width: 390, height: 800 } })}
    >
      <MapContext.Provider value={testMapContext({ adapter })}>
        <ToolOverlays {...NOTHING} {...props} />
      </MapContext.Provider>
    </ChromeLayoutProvider>,
  );
}

describe("ToolOverlays", () => {
  it("hands the element the pin and the directions stops it was given", () => {
    renderOverlays({
      pin: { lat: 10, lng: 20 },
      directions: {
        stops: [
          { id: "a", position: { lat: 10, lng: 20 } },
          { id: "b", position: { lat: 10.5, lng: 20.5 } },
        ],
        showCrosshair: false,
      },
    });
    expect(screen.getByTestId("pin-marker")).toBeInTheDocument();
    expect(
      screen
        .getAllByTestId("directions-stop")
        .map((stop) => stop.querySelector("text")?.textContent),
    ).toEqual(["A", "B"]);
    expect(screen.queryByTestId("directions-crosshair")).toBeNull();
  });

  it("draws the directions crosshair where a stop added at the map centre will go", () => {
    renderOverlays({ directions: { stops: [], showCrosshair: true } });
    const lines = screen
      .getByTestId("directions-crosshair")
      .querySelectorAll("line");
    // The free centre of an 800 px map with a half-height sheet over it.
    expect(Number(lines[0]?.getAttribute("y1"))).toBe(200);
    expect(Number(lines[1]?.getAttribute("x1"))).toBe(195);
  });

  it("draws the directions crosshair to the left of a right-to-left panel", () => {
    document.documentElement.dir = "rtl";
    render(
      <ChromeLayoutProvider
        value={testChromeLayout({
          layout: "panel",
          viewport: { width: 800, height: 600 },
          panelEdge: 300,
        })}
      >
        <MapContext.Provider value={testMapContext()}>
          <ToolOverlays
            {...NOTHING}
            directions={{ stops: [], showCrosshair: true }}
          />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    const lines = screen
      .getByTestId("directions-crosshair")
      .querySelectorAll("line");
    expect(Number(lines[1]?.getAttribute("x1"))).toBe(250);
  });

  it("draws nothing before the map has mounted", () => {
    const { container } = renderOverlays(
      { pin: { lat: 10, lng: 20 } },
      { adapter: null },
    );
    expect(container).toBeEmptyDOMElement();
  });
});
