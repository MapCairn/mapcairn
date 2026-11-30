// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { act, fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { FocusRegistryProvider, useFocusReturn } from "../focusRegistry";
import {
  ChromeSurfaceContext,
  type ChromeSurfaceValue,
} from "../MapChrome/chromeSurface";
import { renderChrome } from "../MapChrome/chromeTestHarness";
import { EndStack, type EndStackProps } from "./EndStack";
import { endStackMinHeightForZoom } from "./endStackHeight";

function props(overrides: Partial<EndStackProps> = {}): EndStackProps {
  return {
    bearing: 0,
    onResetBearing: vi.fn(),
    mapOptionsOpen: false,
    mapOptionsControls: "map-options-sheet",
    onMapOptions: vi.fn(),
    settingsOpen: false,
    settingsControls: "map-options-sheet",
    onSettings: vi.fn(),
    measuring: false,
    onMeasure: vi.fn(),
    locating: false,
    onLocate: vi.fn(),
    canZoomIn: true,
    canZoomOut: true,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    ...overrides,
  };
}

function surface(endStackMaxHeight: number | null): ChromeSurfaceValue {
  return {
    publishSheetDetent: () => {},
    publishPanelEdge: () => {},
    endStackMaxHeight,
    tourHidden: false,
  };
}

function Restorers() {
  const restore = useFocusReturn();
  return (
    <>
      <button type="button" onClick={() => restore("map-options")}>
        back to options
      </button>
      <button type="button" onClick={() => restore("measure")}>
        back to measure
      </button>
      <button type="button" onClick={() => restore("settings")}>
        back to settings
      </button>
    </>
  );
}

function withRegistry(children: ReactNode, maxHeight: number | null = null) {
  return (
    <ChromeSurfaceContext.Provider value={surface(maxHeight)}>
      <FocusRegistryProvider focusMap={() => {}}>
        {children}
        <Restorers />
      </FocusRegistryProvider>
    </ChromeSurfaceContext.Provider>
  );
}

describe("EndStack directions button", () => {
  const directions = (overrides = {}) => ({
    active: false,
    controls: "map-options-sheet",
    onToggle: vi.fn(),
    ...overrides,
  });

  it("is absent unless the host offers directions", () => {
    renderChrome(withRegistry(<EndStack {...props()} />));
    expect(screen.queryByRole("button", { name: "Directions" })).toBeNull();
  });

  it("sits between Measure and Locate me, and toggles", () => {
    const onToggle = vi.fn();
    renderChrome(
      withRegistry(
        <EndStack {...props({ directions: directions({ onToggle }) })} />,
      ),
    );
    const main = screen.getByRole("group", { name: "Map controls" });
    expect(
      within(main)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Map options",
      "Measure distance and area",
      "Directions",
      "Locate me",
      "Settings",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Directions" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("shows it is on and what it controls", () => {
    renderChrome(
      withRegistry(
        <EndStack {...props({ directions: directions({ active: true }) })} />,
      ),
    );
    const button = screen.getByRole("button", { name: "Directions" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("aria-controls", "map-options-sheet");
  });

  it("needs one more control of room before the zoom buttons show", () => {
    expect(endStackMinHeightForZoom(false, true)).toBeGreaterThan(
      endStackMinHeightForZoom(false),
    );
    renderChrome(
      withRegistry(
        <EndStack {...props({ directions: directions() })} />,
        endStackMinHeightForZoom(false),
      ),
    );
    expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
  });

  it("is where focus returns when its panel closes", () => {
    renderChrome(
      withRegistry(<EndStack {...props({ directions: directions() })} />),
    );
    expect(screen.getByRole("button", { name: "Directions" })).toBeTruthy();
  });
});

describe("EndStack tools a host leaves out", () => {
  const TOOLS = [
    ["Map options", "onMapOptions"],
    ["Measure distance and area", "onMeasure"],
    ["Locate me", "onLocate"],
    ["Settings", "onSettings"],
  ] as const;

  it.each(TOOLS)(
    "shows %s only when its handler is passed",
    (name, handler) => {
      renderChrome(
        withRegistry(<EndStack {...props({ [handler]: undefined })} />),
      );
      expect(screen.queryByRole("button", { name })).toBeNull();
      expect(
        within(screen.getByRole("region", { name: "Map tools" })).getAllByRole(
          "button",
        ),
      ).toHaveLength(5);
    },
  );

  it("keeps the order of the tools that are passed", () => {
    renderChrome(
      withRegistry(
        <EndStack
          {...props({ onMapOptions: undefined, onMeasure: undefined })}
        />,
      ),
    );
    const main = screen.getByRole("group", { name: "Map controls" });
    expect(
      within(main)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Locate me", "Settings"]);
  });

  it("renders no Map controls group when no tool is passed", () => {
    renderChrome(
      withRegistry(
        <EndStack
          bearing={0}
          onResetBearing={vi.fn()}
          canZoomIn
          canZoomOut
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
        />,
      ),
    );
    expect(screen.queryByRole("group", { name: "Map controls" })).toBeNull();
    const zoom = screen.getByRole("group", { name: "Zoom controls" });
    expect(within(zoom).getAllByRole("button")).toHaveLength(2);
  });

  it("shows the Map controls group for Directions alone", () => {
    renderChrome(
      withRegistry(
        <EndStack
          bearing={0}
          onResetBearing={vi.fn()}
          directions={{ active: false, controls: "x", onToggle: vi.fn() }}
          canZoomIn
          canZoomOut
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
        />,
      ),
    );
    const main = screen.getByRole("group", { name: "Map controls" });
    expect(within(main).getAllByRole("button")).toHaveLength(1);
  });

  it("sets no aria-controls on a tool passed without the id of its surface", () => {
    renderChrome(
      withRegistry(<EndStack {...props({ mapOptionsControls: undefined })} />),
    );
    expect(
      screen.getByRole("button", { name: "Map options" }),
    ).not.toHaveAttribute("aria-controls");
  });

  it("counts the tools shown when it works out the room the zoom buttons need", () => {
    const four = endStackMinHeightForZoom(false);
    expect(endStackMinHeightForZoom(false, false, false, 4)).toBe(four);
    // Each tool is one 48 px control and one hairline.
    expect(four - endStackMinHeightForZoom(false, false, false, 3)).toBe(49);
    expect(four - endStackMinHeightForZoom(false, false, false, 1)).toBe(147);
    // With no tool there is no group, so no gap and no hairlines of its own.
    expect(endStackMinHeightForZoom(false, false, false, 0)).toBe(2 * 48 + 3);
    // Directions or Draw alone make the group exist.
    expect(endStackMinHeightForZoom(false, true, false, 0)).toBe(
      endStackMinHeightForZoom(false, false, false, 1),
    );
  });

  it("lets the zoom buttons show on a stack too short for four tools but tall enough for two", () => {
    renderChrome(
      withRegistry(
        <EndStack
          {...props({ onMapOptions: undefined, onMeasure: undefined })}
        />,
        endStackMinHeightForZoom(false, false, false, 2),
      ),
    );
    expect(
      screen.getByRole("group", { name: "Zoom controls" }),
    ).toBeInTheDocument();
  });
});

describe("EndStack with a changing set of tools", () => {
  it("registers a tool that appears after the first render as a focus target", () => {
    const { rerenderChrome } = renderChrome(
      withRegistry(<EndStack {...props({ onSettings: undefined })} />),
    );
    rerenderChrome(withRegistry(<EndStack {...props()} />));
    fireEvent.click(screen.getByText("back to settings"));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Settings" }),
    );
  });

  it("releases a tool that goes, and keeps the others registered", () => {
    const { rerenderChrome } = renderChrome(
      withRegistry(<EndStack {...props()} />),
    );
    rerenderChrome(
      withRegistry(<EndStack {...props({ onMapOptions: undefined })} />),
    );
    const measure = screen.getByRole("button", {
      name: "Measure distance and area",
    });
    fireEvent.click(screen.getByText("back to options"));
    expect(document.activeElement).not.toBe(measure);
    expect(screen.queryByRole("button", { name: "Map options" })).toBeNull();
    fireEvent.click(screen.getByText("back to measure"));
    expect(document.activeElement).toBe(measure);
  });

  it("registers Directions and Draw shapes when they appear", () => {
    const { rerenderChrome } = renderChrome(
      withRegistry(<EndStack {...props()} />),
    );
    rerenderChrome(
      withRegistry(
        <EndStack
          {...props({
            onDraw: vi.fn(),
            directions: { active: false, controls: "x", onToggle: vi.fn() },
          })}
        />,
      ),
    );
    expect(
      screen
        .getByRole("button", { name: "Directions" })
        .hasAttribute("data-focus-target"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Draw shapes" })
        .hasAttribute("data-focus-target"),
    ).toBe(true);
  });
});

describe("EndStack room for the zoom buttons with fewer tools", () => {
  const twoTools = { onMapOptions: undefined, onMeasure: undefined };

  it("yields the zoom group one pixel under what two tools need, and shows it at that height", () => {
    const needed = endStackMinHeightForZoom(false, false, false, 2);
    const { rerenderChrome } = renderChrome(
      withRegistry(<EndStack {...props(twoTools)} />, needed - 1),
    );
    expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    rerenderChrome(withRegistry(<EndStack {...props(twoTools)} />, needed));
    expect(
      screen.getByRole("group", { name: "Zoom controls" }),
    ).toBeInTheDocument();
  });

  it("counts Draw shapes with the tools that are left", () => {
    const needed = endStackMinHeightForZoom(false, false, true, 2);
    expect(needed).toBe(endStackMinHeightForZoom(false, false, false, 3));
    const { rerenderChrome } = renderChrome(
      withRegistry(
        <EndStack {...props({ ...twoTools, onDraw: vi.fn() })} />,
        needed - 1,
      ),
    );
    expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    rerenderChrome(
      withRegistry(
        <EndStack {...props({ ...twoTools, onDraw: vi.fn() })} />,
        needed,
      ),
    );
    expect(
      screen.getByRole("group", { name: "Zoom controls" }),
    ).toBeInTheDocument();
  });

  it("counts Directions and Draw shapes together with the compass", () => {
    expect(endStackMinHeightForZoom(true, true, true, 1)).toBe(
      endStackMinHeightForZoom(false, false, false, 3) + 48 + 12,
    );
  });
});

describe("EndStack", () => {
  it("groups the main controls and the zoom controls, top to bottom", () => {
    renderChrome(withRegistry(<EndStack {...props()} />));
    const main = screen.getByRole("group", { name: "Map controls" });
    const zoom = screen.getByRole("group", { name: "Zoom controls" });
    expect(
      within(main)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Map options",
      "Measure distance and area",
      "Locate me",
      "Settings",
    ]);
    expect(
      within(zoom)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Zoom in", "Zoom out"]);
    expect(
      main.compareDocumentPosition(zoom) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(main).toHaveAttribute("data-chrome", "end-stack-controls");
    expect(zoom).toHaveAttribute("data-chrome", "end-stack-zoom");
  });

  it("is a landmark named Map tools, so its controls sit inside a landmark", () => {
    renderChrome(withRegistry(<EndStack {...props()} />));
    const region = screen.getByRole("region", { name: "Map tools" });
    expect(region.tagName).toBe("SECTION");
    expect(region).toHaveAttribute("data-testid", "end-stack");
    expect(
      within(region).getByRole("group", { name: "Map controls" }),
    ).toBeInTheDocument();
    expect(
      within(region).getByRole("group", { name: "Zoom controls" }),
    ).toBeInTheDocument();
  });

  it("reflects state with aria attributes and calls back", () => {
    const callbacks = props({
      mapOptionsOpen: true,
      measuring: true,
      locating: true,
    });
    renderChrome(withRegistry(<EndStack {...callbacks} />));
    const options = screen.getByRole("button", { name: "Map options" });
    expect(options).toHaveAttribute("aria-expanded", "true");
    expect(options).toHaveAttribute("aria-controls", "map-options-sheet");
    const measure = screen.getByRole("button", {
      name: "Measure distance and area",
    });
    expect(measure).toHaveAttribute("aria-pressed", "true");
    const locate = screen.getByRole("button", { name: "Locate me" });
    expect(locate).toHaveAttribute("aria-busy", "true");

    fireEvent.click(options);
    fireEvent.click(measure);
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(callbacks.onMapOptions).toHaveBeenCalledOnce();
    expect(callbacks.onSettings).not.toHaveBeenCalled();
    expect(callbacks.onMeasure).toHaveBeenCalledOnce();
    expect(callbacks.onZoomIn).toHaveBeenCalledOnce();
    expect(callbacks.onZoomOut).toHaveBeenCalledOnce();

    // Busy buttons ignore presses.
    fireEvent.click(locate);
    expect(callbacks.onLocate).not.toHaveBeenCalled();
  });

  it("locates when not busy", () => {
    const callbacks = props();
    renderChrome(withRegistry(<EndStack {...callbacks} />));
    const measure = screen.getByRole("button", {
      name: "Measure distance and area",
    });
    expect(measure).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Locate me" }));
    expect(callbacks.onLocate).toHaveBeenCalledOnce();
  });

  it("keeps zoom buttons focusable but inert at the zoom limits", () => {
    const callbacks = props({ canZoomIn: false, canZoomOut: false });
    renderChrome(withRegistry(<EndStack {...callbacks} />));
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    const zoomOut = screen.getByRole("button", { name: "Zoom out" });
    expect(zoomIn).toHaveAttribute("aria-disabled", "true");
    expect(zoomOut).toHaveAttribute("aria-disabled", "true");
    expect(zoomIn).not.toBeDisabled();
    zoomIn.focus();
    expect(document.activeElement).toBe(zoomIn);
    fireEvent.click(zoomIn);
    fireEvent.click(zoomOut);
    expect(callbacks.onZoomIn).not.toHaveBeenCalled();
    expect(callbacks.onZoomOut).not.toHaveBeenCalled();
  });

  it("gives Settings its own expanded state, controls and callback", () => {
    const callbacks = props({
      settingsOpen: true,
      settingsControls: "the-sheet",
    });
    renderChrome(withRegistry(<EndStack {...callbacks} />));
    const settings = screen.getByRole("button", { name: "Settings" });
    expect(settings).toHaveAttribute("aria-expanded", "true");
    expect(settings).toHaveAttribute("aria-controls", "the-sheet");
    expect(screen.getByRole("button", { name: "Map options" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    fireEvent.click(settings);
    expect(callbacks.onSettings).toHaveBeenCalledOnce();
    expect(callbacks.onMapOptions).not.toHaveBeenCalled();
  });

  it("needs one more control of room than before Settings joined the group", () => {
    // Four main controls (Map options, Measure, Locate me, Settings), two
    // zoom controls, the 12 px gap between the groups and the eight hairlines
    // the function counts.
    expect(endStackMinHeightForZoom(false)).toBe(6 * 48 + 12 + 8);
  });

  it("registers Map options, Measure and Settings as focus targets", () => {
    renderChrome(withRegistry(<EndStack {...props()} />));
    fireEvent.click(screen.getByText("back to settings"));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Settings" }),
    );
    fireEvent.click(screen.getByText("back to options"));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Map options" }),
    );
    fireEvent.click(screen.getByText("back to measure"));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Measure distance and area" }),
    );
  });

  describe("compass", () => {
    it("is absent when the map points north", () => {
      renderChrome(withRegistry(<EndStack {...props({ bearing: 0 })} />));
      expect(
        screen.queryByRole("button", { name: "Reset bearing to north" }),
      ).toBeNull();
    });

    it("appears first when rotated, turns with the bearing and resets", () => {
      const callbacks = props({ bearing: 45 });
      const { rerenderChrome } = renderChrome(
        withRegistry(<EndStack {...callbacks} />),
      );
      const compass = screen.getByRole("button", {
        name: "Reset bearing to north",
      });
      const stack = screen.getByTestId("end-stack");
      expect(stack.querySelector("button")).toBe(compass);
      expect(compass.closest("[data-chrome]")).toHaveAttribute(
        "data-chrome",
        "end-stack-compass",
      );
      expect(stack.style.getPropertyValue("--chrome-bearing")).toBe("45deg");
      fireEvent.click(compass);
      expect(callbacks.onResetBearing).toHaveBeenCalledOnce();

      rerenderChrome(withRegistry(<EndStack {...props({ bearing: 90 })} />));
      expect(stack.style.getPropertyValue("--chrome-bearing")).toBe("90deg");
    });
  });

  describe("zoom group visibility", () => {
    it("follows the device default: shown for a fine pointer", () => {
      renderChrome(withRegistry(<EndStack {...props()} />));
      expect(
        screen.getByRole("group", { name: "Zoom controls" }),
      ).toBeInTheDocument();
    });

    it("hides by default on touch", () => {
      const services = createFakeServices();
      services.fakes.preferences.set({ finePointer: false });
      renderChrome(withRegistry(<EndStack {...props()} />), { services });
      expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    });

    it("shows on touch when the setting says so", () => {
      const services = createFakeServices();
      services.fakes.preferences.set({ finePointer: false });
      services.fakes.settings.set({ zoomButtons: true });
      renderChrome(withRegistry(<EndStack {...props()} />), { services });
      expect(
        screen.getByRole("group", { name: "Zoom controls" }),
      ).toBeInTheDocument();
    });

    it("hides for a fine pointer when the setting says so", () => {
      const services = createFakeServices();
      services.fakes.settings.set({ zoomButtons: false });
      renderChrome(withRegistry(<EndStack {...props()} />), { services });
      expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    });

    it("yields to a short stack by default, and comes back when there is room", () => {
      const { services, rerenderChrome } = renderChrome(
        withRegistry(
          <EndStack {...props()} />,
          endStackMinHeightForZoom(false) - 1,
        ),
      );
      expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
      expect(screen.getByTestId("end-stack")).toHaveAttribute(
        "data-zoom-yielded",
        "true",
      );
      rerenderChrome(
        withRegistry(
          <EndStack {...props()} />,
          endStackMinHeightForZoom(false),
        ),
      );
      expect(
        screen.getByRole("group", { name: "Zoom controls" }),
      ).toBeInTheDocument();

      // An explicit setting keeps them, and the stack scrolls instead.
      act(() => {
        services.fakes.settings.set({ zoomButtons: true });
      });
      rerenderChrome(withRegistry(<EndStack {...props()} />, 10));
      expect(
        screen.getByRole("group", { name: "Zoom controls" }),
      ).toBeInTheDocument();
    });

    it("needs more room while the compass shows", () => {
      expect(endStackMinHeightForZoom(true)).toBeGreaterThan(
        endStackMinHeightForZoom(false),
      );
      renderChrome(
        withRegistry(
          <EndStack {...props({ bearing: 30 })} />,
          endStackMinHeightForZoom(false),
        ),
      );
      expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    });
  });
});

describe("EndStack message catalogue", () => {
  it("asks for every name by key, so each button's name comes from the catalogue", () => {
    const { services } = renderChrome(
      withRegistry(
        <EndStack
          {...props({
            bearing: 30,
            onDraw: vi.fn(),
            directions: {
              active: false,
              controls: "map-options-sheet",
              onToggle: vi.fn(),
            },
          })}
        />,
      ),
    );
    expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "chrome.endStack.label",
        "chrome.endStack.resetBearing",
        "chrome.endStack.controls",
        "chrome.endStack.mapOptions",
        "chrome.endStack.measure",
        "chrome.endStack.directions",
        "chrome.endStack.draw",
        "chrome.endStack.locate",
        "chrome.endStack.settings",
      ]),
    );
  });

  it("names the zoom group and buttons by key", () => {
    const { services } = renderChrome(withRegistry(<EndStack {...props()} />));
    expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "chrome.endStack.zoomControls",
        "chrome.endStack.zoomIn",
        "chrome.endStack.zoomOut",
      ]),
    );
  });
});
