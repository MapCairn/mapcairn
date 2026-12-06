// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { endStackHeightOf } from "../MapChrome/chromeSelectors";
import { createChromeSession } from "../MapChrome/chromeSession";
import { elementHost } from "./EndStack.css";
import { endStackContent } from "./endStackContent";
import { endStackMinHeightForZoom } from "./endStackHeight";
import { type EndStackPartProps, endStackPart } from "./endStackPart";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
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

function props(overrides: Partial<EndStackPartProps> = {}): EndStackPartProps {
  return {
    content: WORDS,
    zoomButtons: null,
    finePointer: true,
    availableHeight: Number.POSITIVE_INFINITY,
    bearing: 0,
    onResetBearing: vi.fn(),
    locating: false,
    onLocate: vi.fn(),
    canZoomIn: true,
    canZoomOut: true,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    ...overrides,
  };
}

let leaf: MountedLeaf<"endStack", EndStackPartProps> | undefined;

/** Draws the stack in the page, as the chrome does: set, then drawn. */
function show(overrides: Partial<EndStackPartProps> = {}) {
  const initial = props(overrides);
  leaf = mountLeaf(tags, endStackPart, initial);
  document.body.append(leaf.element);
  // The element draws what it does once it is in the page (`updated`), so it is set again there.
  leaf.update(initial);
}

/** Sets the drawn stack again, as the chrome does. */
function change(overrides: Partial<EndStackPartProps> = {}) {
  leaf?.update(props(overrides));
}

afterEach(() => {
  leaf?.destroy();
  leaf = undefined;
});

const stack = () => screen.getByTestId("end-stack");
const element = () => stack().parentElement as HTMLElement;
const button = (name: string) => within(stack()).getByRole("button", { name });
const missing = (name: string) =>
  within(stack()).queryByRole("button", { name });
const zoomGroup = () => screen.queryByRole("group", { name: "Zoom controls" });
const press = (name: string) => fireEvent.click(button(name));

describe("endStackPart", () => {
  it("draws the stack as it is set, with a host that makes no box", () => {
    show({ bearing: 20 });

    expect(element().localName).toMatch(/^mapcairn-end-stack-/);
    expect(element().className).toBe(elementHost);
    expect(
      within(stack())
        .getAllByRole("button")
        .map((found) => found.getAttribute("aria-label")),
    ).toEqual(["Reset bearing to north", "Locate me", "Zoom in", "Zoom out"]);
  });

  it("names its landmark and buttons from the words it is given", () => {
    show({
      content: {
        ...WORDS,
        landmarkName: "Map tools (Pine)",
        zoomIn: "Closer",
      },
    });

    expect(screen.getByRole("region", { name: "Map tools (Pine)" })).toBe(
      stack(),
    );
    expect(button("Closer")).toBeInTheDocument();
  });

  it("hands over the bearing", () => {
    show({ bearing: 45 });
    expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("45deg");

    change({ bearing: 90 });

    expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("90deg");
  });

  it.each([
    ["Locate me", "aria-busy", { locating: true }, "true"],
    ["Zoom in", "aria-disabled", { canZoomIn: false }, "true"],
    ["Zoom out", "aria-disabled", { canZoomOut: false }, "true"],
  ])("hands over the state of %s (%s)", (name, attribute, changed, value) => {
    show();
    expect(button(name).getAttribute(attribute)).not.toBe(value);

    change(changed);

    expect(button(name).getAttribute(attribute)).toBe(value);
  });

  it.each([
    ["Locate me", "onLocate"],
    ["Zoom in", "onZoomIn"],
    ["Zoom out", "onZoomOut"],
    ["Reset bearing to north", "onResetBearing"],
  ] as const)("hands over what to call for %s", (name, handler) => {
    const first = vi.fn();
    const second = vi.fn();
    show({ bearing: 20, [handler]: first });
    change({ bearing: 20, [handler]: second });

    press(name);

    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it("offers Locate me only while onLocate is passed", () => {
    show({ onLocate: undefined });
    expect(missing("Locate me")).toBeNull();

    change();
    expect(button("Locate me")).toBeInTheDocument();

    change({ onLocate: undefined });
    expect(missing("Locate me")).toBeNull();
  });

  describe("the zoom group", () => {
    it("shows for a fine pointer, and not by default on touch", () => {
      show();
      expect(zoomGroup()).toBeInTheDocument();
      leaf?.destroy();
      show({ finePointer: false });

      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("false");
    });

    it.each([
      [true, false],
      [false, true],
    ])(
      "follows the setting %s whatever the pointer",
      (zoomButtons, finePointer) => {
        show({ zoomButtons, finePointer });

        expect(zoomGroup() !== null).toBe(zoomButtons);
      },
    );

    it("yields to a short stack by default, comes back with room, and stays when asked for", () => {
      const needed = endStackMinHeightForZoom(false);
      show({ availableHeight: needed - 1 });
      expect(zoomGroup()).toBeNull();
      expect(stack().dataset.zoomYielded).toBe("true");

      change({ availableHeight: needed });
      expect(zoomGroup()).toBeInTheDocument();
      expect(stack().dataset.zoomYielded).toBe("false");

      change({ zoomButtons: true, availableHeight: 10 });
      expect(zoomGroup()).toBeInTheDocument();
    });

    it("keeps the same Zoom in button, and its focus, while a status message changes the stack's own height", () => {
      const session = createChromeSession();
      const needed = endStackMinHeightForZoom(false);
      const heightWith = (endStackMaxHeight: number) =>
        endStackHeightOf({
          ...session.getState(),
          endStackMaxHeight,
          endStackZoomHeight: needed,
        });
      show({ availableHeight: heightWith(needed + 150) });
      const zoomIn = screen.getByRole("button", { name: "Zoom in" });
      zoomIn.focus();

      change({ availableHeight: heightWith(needed - 100) });

      expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();
    });

    it("has all the room it needs with no limit", () => {
      show({ availableHeight: Number.POSITIVE_INFINITY });

      expect(zoomGroup()).toBeInTheDocument();
    });

    it("needs more room while the compass shows", () => {
      show({
        bearing: 30,
        availableHeight: endStackMinHeightForZoom(false),
      });

      expect(zoomGroup()).toBeNull();
    });

    it("needs one control less room without onLocate, and no less than that", () => {
      const needed = endStackMinHeightForZoom(false, 0);
      show({ onLocate: undefined, availableHeight: needed });
      expect(zoomGroup()).toBeInTheDocument();

      change({ onLocate: undefined, availableHeight: needed - 1 });

      expect(zoomGroup()).toBeNull();
    });

    it("keeps the same Zoom in button, and its focus, while the height changes without crossing the limit", () => {
      const needed = endStackMinHeightForZoom(false);
      show({ availableHeight: needed + 50 });
      const zoomIn = button("Zoom in");
      zoomIn.focus();

      change({ availableHeight: needed });

      expect(button("Zoom in")).toBe(zoomIn);
      expect(zoomIn).toHaveFocus();
    });
  });
});
