// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type FocusTarget } from "@mapcairn/core";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MapContext } from "../../host";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { FocusRegistryProvider, useFocusReturn } from "../focusRegistry";
import {
  ChromeSurfaceContext,
  type ChromeSurfaceValue,
} from "../MapChrome/chromeSurface";
import { renderChrome, testMapContext } from "../MapChrome/chromeTestHarness";
import { EndStack, type EndStackProps } from "./EndStack";
import { elementHost } from "./EndStack.css";
import type { EndStackElement } from "./EndStackElement";
import { endStackMinHeightForZoom } from "./endStackHeight";

beforeAll(async () => {
  await privateElements.define();
});

function props(overrides: Partial<EndStackProps> = {}): EndStackProps {
  return {
    bearing: 0,
    onResetBearing: vi.fn(),
    mapOptionsOpen: false,
    mapOptionsControls: "options-sheet",
    onMapOptions: vi.fn(),
    settingsOpen: false,
    settingsControls: "settings-sheet",
    onSettings: vi.fn(),
    measuring: false,
    onMeasure: vi.fn(),
    directions: {
      active: false,
      controls: "directions-sheet",
      onToggle: vi.fn(),
    },
    drawing: false,
    onDraw: vi.fn(),
    locating: false,
    onLocate: vi.fn(),
    canZoomIn: true,
    canZoomOut: true,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    ...overrides,
  };
}

function surface(
  endStackMaxHeight: number | null,
  endStackZoomHeight?: number | null,
): ChromeSurfaceValue {
  return {
    publishSheetDetent: () => {},
    publishPanelEdge: () => {},
    endStackMaxHeight,
    endStackZoomHeight,
    tourHidden: false,
  };
}

const TARGETS: readonly FocusTarget[] = [
  "map-options",
  "measure",
  "directions",
  "draw",
  "settings",
];

/** A button for each focus target, and where focus went when none was registered. */
function Restorers() {
  const restore = useFocusReturn();
  return TARGETS.map((target) => (
    <button key={target} type="button" onClick={() => restore(target)}>
      back to {target}
    </button>
  ));
}

const focusMap = vi.fn();

function part(
  overrides: Partial<EndStackProps> = {},
  heights: ChromeSurfaceValue = surface(null),
) {
  return (
    <ChromeSurfaceContext.Provider value={heights}>
      <FocusRegistryProvider focusMap={focusMap}>
        <EndStack {...props(overrides)} />
        <Restorers />
      </FocusRegistryProvider>
    </ChromeSurfaceContext.Provider>
  );
}

const stack = () => screen.getByTestId("end-stack");
const element = () => stack().parentElement as EndStackElement;
const button = (name: string) => within(stack()).getByRole("button", { name });
const missing = (name: string) =>
  within(stack()).queryByRole("button", { name });
const zoomGroup = () => screen.queryByRole("group", { name: "Zoom controls" });
const press = (name: string) => fireEvent.click(button(name));

describe("EndStack", () => {
  it("draws the stack in the commit it is drawn in, with a host that makes no box", () => {
    renderChrome(part({ bearing: 20 }));

    expect(element().localName).toMatch(/^mapcairn-end-stack-/);
    expect(element().className).toBe(elementHost);
    expect(
      within(stack())
        .getAllByRole("button")
        .map((found) => found.getAttribute("aria-label")),
    ).toEqual([
      "Reset bearing to north",
      "Map options",
      "Measure distance and area",
      "Directions",
      "Draw shapes",
      "Locate me",
      "Settings",
      "Zoom in",
      "Zoom out",
    ]);
  });

  it("draws nothing on a server, and no style attribute", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <MapContext.Provider value={testMapContext()}>
          <FocusRegistryProvider focusMap={focusMap}>
            <EndStack {...props()} />
          </FocusRegistryProvider>
        </MapContext.Provider>
      </ServicesProvider>,
    );

    expect(html).not.toContain("end-stack");
    expect(html).not.toMatch(/style=/);
  });

  it("names its landmark from the catalogue, with the map's label", () => {
    const { services } = renderChrome(part(), {
      map: testMapContext({ label: "Pine" }),
    });

    expect(screen.getByRole("region", { name: "Map tools (Pine)" })).toBe(
      stack(),
    );
    expect(services.fakes.messages.calls).toContainEqual({
      key: "chrome.endStack.label",
      params: {},
    });
    expect(services.fakes.messages.calls).toContainEqual({
      key: "chrome.endStack.zoomIn",
      params: {},
    });
  });

  it("hands over the bearing", () => {
    const { rerenderChrome } = renderChrome(part({ bearing: 45 }));
    expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("45deg");

    rerenderChrome(part({ bearing: 90 }));

    expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("90deg");
  });

  it.each([
    ["Map options", "aria-expanded", { mapOptionsOpen: true }, "true"],
    ["Settings", "aria-expanded", { settingsOpen: true }, "true"],
    ["Measure distance and area", "aria-pressed", { measuring: true }, "true"],
    ["Draw shapes", "aria-pressed", { drawing: true }, "true"],
    [
      "Directions",
      "aria-pressed",
      {
        directions: {
          active: true,
          controls: "directions-sheet",
          onToggle: vi.fn(),
        },
      },
      "true",
    ],
    ["Locate me", "aria-busy", { locating: true }, "true"],
    ["Zoom in", "aria-disabled", { canZoomIn: false }, "true"],
    ["Zoom out", "aria-disabled", { canZoomOut: false }, "true"],
  ])("hands over the state of %s (%s)", (name, attribute, change, value) => {
    const { rerenderChrome } = renderChrome(part());
    expect(button(name).getAttribute(attribute)).not.toBe(value);

    rerenderChrome(part(change));

    expect(button(name).getAttribute(attribute)).toBe(value);
  });

  it.each([
    ["Map options", "options-sheet"],
    ["Settings", "settings-sheet"],
    ["Directions", "directions-sheet"],
  ])("hands over what %s opens", (name, controls) => {
    renderChrome(part());

    expect(button(name).getAttribute("aria-controls")).toBe(controls);
  });

  it("sets no aria-controls on a tool passed without the id of its surface", () => {
    renderChrome(part({ mapOptionsControls: undefined }));

    expect(button("Map options").hasAttribute("aria-controls")).toBe(false);
  });

  it.each([
    ["Map options", "onMapOptions"],
    ["Measure distance and area", "onMeasure"],
    ["Draw shapes", "onDraw"],
    ["Locate me", "onLocate"],
    ["Settings", "onSettings"],
    ["Zoom in", "onZoomIn"],
    ["Zoom out", "onZoomOut"],
    ["Reset bearing to north", "onResetBearing"],
  ] as const)("hands over what to call for %s", (name, handler) => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerenderChrome } = renderChrome(
      part({ bearing: 20, [handler]: first }),
    );
    rerenderChrome(part({ bearing: 20, [handler]: second }));

    press(name);

    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it("hands over what to call for Directions", () => {
    const onToggle = vi.fn();
    renderChrome(
      part({ directions: { active: false, controls: "x", onToggle } }),
    );

    press("Directions");

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it.each([
    ["Map options", "onMapOptions"],
    ["Measure distance and area", "onMeasure"],
    ["Directions", "directions"],
    ["Draw shapes", "onDraw"],
    ["Locate me", "onLocate"],
    ["Settings", "onSettings"],
  ] as const)("offers %s only while %s is passed", (name, prop) => {
    const { rerenderChrome } = renderChrome(part({ [prop]: undefined }));
    expect(missing(name)).toBeNull();

    rerenderChrome(part());
    expect(button(name)).toBeInTheDocument();

    rerenderChrome(part({ [prop]: undefined }));
    expect(missing(name)).toBeNull();
  });

  describe("where focus returns", () => {
    const NAMES: Readonly<Record<string, string>> = {
      "map-options": "Map options",
      measure: "Measure distance and area",
      directions: "Directions",
      draw: "Draw shapes",
      settings: "Settings",
    };
    const NONE: Partial<EndStackProps> = {
      onMapOptions: undefined,
      onMeasure: undefined,
      directions: undefined,
      onDraw: undefined,
      onSettings: undefined,
    };

    it.each(TARGETS)("is the %s button from the first commit", (target) => {
      renderChrome(part());

      fireEvent.click(screen.getByText(`back to ${target}`));

      expect(button(NAMES[target] as string)).toHaveFocus();
    });

    it.each(TARGETS)(
      "is the %s button once the tool appears, and the map once it goes",
      (target) => {
        const { rerenderChrome } = renderChrome(part(NONE));
        rerenderChrome(part());
        fireEvent.click(screen.getByText(`back to ${target}`));
        expect(button(NAMES[target] as string)).toHaveFocus();

        focusMap.mockClear();
        rerenderChrome(part(NONE));
        fireEvent.click(screen.getByText(`back to ${target}`));

        expect(focusMap).toHaveBeenCalledOnce();
      },
    );

    it("releases the one tool that goes, and still returns to Measure", () => {
      const { rerenderChrome } = renderChrome(part());
      rerenderChrome(part({ onMapOptions: undefined }));

      focusMap.mockClear();
      fireEvent.click(screen.getByText("back to map-options"));
      expect(focusMap).toHaveBeenCalledOnce();

      fireEvent.click(screen.getByText("back to measure"));
      expect(button("Measure distance and area")).toHaveFocus();
    });
  });

  describe("the zoom group", () => {
    it("shows for a fine pointer, and not by default on touch", () => {
      const touch = createFakeServices();
      touch.fakes.preferences.set({ finePointer: false });

      const { unmount } = renderChrome(part());
      expect(zoomGroup()).toBeInTheDocument();
      unmount();
      renderChrome(part(), { services: touch });

      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("false");
    });

    it.each([
      [true, false],
      [false, true],
    ])(
      "follows the setting %s whatever the pointer",
      (zoomButtons, finePointer) => {
        const services = createFakeServices();
        services.fakes.preferences.set({ finePointer });
        services.fakes.settings.set({ zoomButtons });

        renderChrome(part(), { services });

        expect(zoomGroup() !== null).toBe(zoomButtons);
      },
    );

    it("yields to a short stack by default, comes back with room, and stays when asked for", () => {
      const needed = endStackMinHeightForZoom(false, true, true);
      const { services, rerenderChrome } = renderChrome(
        part({}, surface(needed - 1)),
      );
      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("true");

      rerenderChrome(part({}, surface(needed)));
      expect(zoomGroup()).toBeInTheDocument();
      expect(stack().dataset.zoomYielded).toBe("false");

      act(() => {
        services.fakes.settings.set({ zoomButtons: true });
      });
      rerenderChrome(part({}, surface(10)));
      expect(zoomGroup()).toBeInTheDocument();
    });

    it("needs more room while the compass shows", () => {
      renderChrome(
        part(
          { bearing: 30 },
          surface(endStackMinHeightForZoom(false, true, true)),
        ),
      );

      expect(zoomGroup()).toBeNull();
    });

    it.each([
      ["Directions", { directions: undefined }, false, true],
      ["Draw shapes", { onDraw: undefined }, true, false],
    ])(
      "counts %s among what needs room",
      (_name, without, directions, draw) => {
        const needed = endStackMinHeightForZoom(false, directions, draw);
        const { rerenderChrome } = renderChrome(part(without, surface(needed)));
        expect(zoomGroup()).toBeInTheDocument();

        rerenderChrome(part({}, surface(needed)));

        expect(zoomGroup()).toBeNull();
      },
    );

    it.each(["onMapOptions", "onMeasure", "onLocate", "onSettings"] as const)(
      "needs one control less room without %s, and no less than that",
      (handler) => {
        const needed = endStackMinHeightForZoom(false, false, false, 3);
        const three = {
          directions: undefined,
          onDraw: undefined,
          [handler]: undefined,
        };
        const { rerenderChrome } = renderChrome(part(three, surface(needed)));
        expect(zoomGroup()).toBeInTheDocument();

        rerenderChrome(part(three, surface(needed - 1)));

        expect(zoomGroup()).toBeNull();
      },
    );

    it("is judged by the height without status messages where one is given", () => {
      const needed = endStackMinHeightForZoom(false, true, true);
      const { rerenderChrome } = renderChrome(
        part({}, surface(needed - 100, needed)),
      );
      expect(zoomGroup()).toBeInTheDocument();
      const zoomIn = button("Zoom in");
      zoomIn.focus();

      rerenderChrome(part({}, surface(needed + 50, needed)));
      expect(button("Zoom in")).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();

      rerenderChrome(part({}, surface(needed + 50, needed - 1)));
      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("true");
    });

    it("keeps the same Zoom in button, and its focus, when a message comes and goes", () => {
      const tall = endStackMinHeightForZoom(false, true, true) + 50;
      const short = tall - 150;
      const { rerenderChrome } = renderChrome(part({}, surface(tall, tall)));
      const zoomIn = button("Zoom in");
      zoomIn.focus();

      rerenderChrome(part({}, surface(short, tall)));
      expect(button("Zoom in")).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();

      rerenderChrome(part({}, surface(tall, tall)));
      expect(button("Zoom in")).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();
    });

    it("falls back to the stack's own height where none is given", () => {
      const needed = endStackMinHeightForZoom(false, true, true);

      renderChrome(part({}, surface(needed - 1, null)));

      expect(zoomGroup()).toBeNull();
    });
  });
});
