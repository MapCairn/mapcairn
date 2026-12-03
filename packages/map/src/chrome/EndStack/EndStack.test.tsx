// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type FocusTarget,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { createFocusTargets } from "../focusTargets";
import { endStackHeightOf } from "../MapChrome/chromeSelectors";
import { createChromeSession } from "../MapChrome/chromeSession";
import { renderChrome } from "../MapChrome/chromeTestHarness";
import { EndStack, type EndStackProps } from "./EndStack";
import { elementHost } from "./EndStack.css";
import type { EndStackElement } from "./EndStackElement";
import { endStackContent } from "./endStackContent";
import { endStackMinHeightForZoom } from "./endStackHeight";

beforeAll(async () => {
  await privateElements.define();
});

const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

/**
 * The stack's properties as the chrome builds them: a fine pointer and no
 * setting, so the zoom group shows unless the stack is too short. The same
 * words object is handed over each time, as the chrome does until a word
 * changes. The stack reads neither the services nor the map.
 */
const WORDS = endStackContent(messages, "Map tools");

function props(overrides: Partial<EndStackProps> = {}): EndStackProps {
  return {
    focus,
    content: WORDS,
    zoomButtons: null,
    finePointer: true,
    availableHeight: Number.POSITIVE_INFINITY,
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

const TARGETS: readonly FocusTarget[] = [
  "map-options",
  "measure",
  "directions",
  "draw",
  "settings",
];

/** A button for each focus target, and where focus went when none was registered. */
function Restorers() {
  return TARGETS.map((target) => (
    <button key={target} type="button" onClick={() => focus.restore(target)}>
      back to {target}
    </button>
  ));
}

const focusMap = vi.fn();
const focus = createFocusTargets(() => focusMap());

function part(overrides: Partial<EndStackProps> = {}) {
  return (
    <>
      <EndStack {...props(overrides)} />
      <Restorers />
    </>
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
    const html = renderToString(<EndStack {...props()} />);

    expect(html).not.toContain("end-stack");
    expect(html).not.toMatch(/style=/);
  });

  it("names its landmark and buttons from the words it is given", () => {
    renderChrome(
      part({
        content: {
          ...WORDS,
          landmarkName: "Map tools (Pine)",
          zoomIn: "Closer",
        },
      }),
    );

    expect(screen.getByRole("region", { name: "Map tools (Pine)" })).toBe(
      stack(),
    );
    expect(button("Closer")).toBeInTheDocument();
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
      const { unmount } = renderChrome(part());
      expect(zoomGroup()).toBeInTheDocument();
      unmount();
      renderChrome(part({ finePointer: false }));

      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("false");
    });

    it.each([
      [true, false],
      [false, true],
    ])(
      "follows the setting %s whatever the pointer",
      (zoomButtons, finePointer) => {
        renderChrome(part({ zoomButtons, finePointer }));

        expect(zoomGroup() !== null).toBe(zoomButtons);
      },
    );

    it("yields to a short stack by default, comes back with room, and stays when asked for", () => {
      const needed = endStackMinHeightForZoom(false, true, true);
      const { rerenderChrome } = renderChrome(
        part({ availableHeight: needed - 1 }),
      );
      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("true");

      rerenderChrome(part({ availableHeight: needed }));
      expect(zoomGroup()).toBeInTheDocument();
      expect(stack().dataset.zoomYielded).toBe("false");

      rerenderChrome(part({ zoomButtons: true, availableHeight: 10 }));
      expect(zoomGroup()).toBeInTheDocument();
    });

    it("keeps the same Zoom in button, and its focus, while a status message changes the stack's own height", () => {
      const session = createChromeSession({ modal: false });
      const needed = endStackMinHeightForZoom(false, true, true);
      const heightWith = (endStackMaxHeight: number) =>
        endStackHeightOf({
          ...session.getState(),
          endStackMaxHeight,
          endStackZoomHeight: needed,
        });
      const { rerenderChrome } = renderChrome(
        part({ availableHeight: heightWith(needed + 150) }),
      );
      const zoomIn = screen.getByRole("button", { name: "Zoom in" });
      zoomIn.focus();

      rerenderChrome(part({ availableHeight: heightWith(needed - 100) }));

      expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();
    });

    it("has all the room it needs with no limit", () => {
      renderChrome(part({ availableHeight: Number.POSITIVE_INFINITY }));

      expect(zoomGroup()).toBeInTheDocument();
    });

    it("needs more room while the compass shows", () => {
      renderChrome(
        part({
          bearing: 30,
          availableHeight: endStackMinHeightForZoom(false, true, true),
        }),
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
        const availableHeight = needed;
        const { rerenderChrome } = renderChrome(
          part({ ...without, availableHeight }),
        );
        expect(zoomGroup()).toBeInTheDocument();

        rerenderChrome(part({ availableHeight }));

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
        const { rerenderChrome } = renderChrome(
          part({ ...three, availableHeight: needed }),
        );
        expect(zoomGroup()).toBeInTheDocument();

        rerenderChrome(part({ ...three, availableHeight: needed - 1 }));

        expect(zoomGroup()).toBeNull();
      },
    );

    it("keeps the same Zoom in button, and its focus, while the height changes without crossing the limit", () => {
      const needed = endStackMinHeightForZoom(false, true, true);
      const { rerenderChrome } = renderChrome(
        part({ availableHeight: needed + 50 }),
      );
      const zoomIn = button("Zoom in");
      zoomIn.focus();

      rerenderChrome(part({ availableHeight: needed }));

      expect(button("Zoom in")).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();
    });
  });
});
