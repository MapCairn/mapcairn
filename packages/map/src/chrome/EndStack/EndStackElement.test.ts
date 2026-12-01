// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import {
  CIRCLE_NOTCH_ICON,
  GPS_FIX_ICON,
  NAVIGATION_ARROW_ICON,
} from "../../lit/icons.generated";
import { controlGroup } from "../../ui/ControlGroup/ControlGroup.css";
import { iconButton, pressedBar } from "../../ui/IconButton/IconButton.css";
import { surface } from "../../ui/Surface/Surface.css";
import * as styles from "./EndStack.css";
import type { EndStackElement } from "./EndStackElement";
import type { endStackContent } from "./endStackContent";

const tags = definePrivateElements();

const CONTENT = {
  landmarkName: "Map tools",
  resetBearing: "Reset bearing to north",
  controls: "Map controls",
  mapOptions: "Map options",
  measure: "Measure distance and area",
  directions: "Directions",
  draw: "Draw shapes",
  locate: "Locate me",
  settings: "Settings",
  zoomControls: "Zoom controls",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
} satisfies ReturnType<typeof endStackContent>;

const EVERY_TOOL = {
  hasMapOptions: true,
  hasMeasure: true,
  hasDirections: true,
  hasDraw: true,
  hasLocate: true,
  hasSettings: true,
  showZoom: true,
} satisfies Partial<EndStackElement>;

async function mountStack(
  properties: Partial<EndStackElement> = {},
): Promise<EndStackElement> {
  const element = document.createElement(tags.endStack) as EndStackElement;
  Object.assign(element, { content: CONTENT, ...EVERY_TOOL, ...properties });
  return mountElement(element);
}

async function set(
  element: EndStackElement,
  properties: Partial<EndStackElement>,
): Promise<void> {
  Object.assign(element, properties);
  await element.updateComplete;
}

const stack = () => screen.getByTestId("end-stack");
const button = (name: string) => screen.getByRole("button", { name });
const missing = (name: string) => screen.queryByRole("button", { name });
const namesIn = (group: string) =>
  within(screen.getByRole("group", { name: group }))
    .getAllByRole("button")
    .map((found) => found.getAttribute("aria-label"));
const iconPath = (name: string) =>
  button(name).querySelector("path")?.getAttribute("d");

afterEach(() => {
  unmountElements();
  vi.unstubAllGlobals();
});

describe("the private end stack element", () => {
  it("is a landmark named as it is told, in the light DOM, with no text of its own", async () => {
    const element = await mountStack({ bearing: 20 });

    const region = screen.getByRole("region", { name: "Map tools" });
    expect(region).toBe(stack());
    expect(region.tagName).toBe("SECTION");
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(region.className).toBe(styles.stack);
    // Whitespace between the tags would be text of the page.
    expect(element.textContent).toBe("");
    expect(element.querySelector("[style]:not(section)")).toBeNull();
  });

  it("draws nothing before it is handed its words", async () => {
    const element = await mountElement(
      document.createElement(tags.endStack) as EndStackElement,
    );

    expect(element.querySelector("section")).toBeNull();
  });

  it("holds the main controls and the zoom controls, top to bottom, in groups of plain buttons", async () => {
    await mountStack();

    expect(namesIn("Map controls")).toEqual([
      "Map options",
      "Measure distance and area",
      "Directions",
      "Draw shapes",
      "Locate me",
      "Settings",
    ]);
    expect(namesIn("Zoom controls")).toEqual(["Zoom in", "Zoom out"]);
    const groups = screen.getAllByRole("group");
    expect(groups.map((group) => group.dataset.chrome)).toEqual([
      "end-stack-controls",
      "end-stack-zoom",
    ]);
    for (const group of groups) {
      expect(group.className).toBe(
        `${surface({ variant: "floating", radius: "control" })} ${controlGroup} ${styles.group}`,
      );
    }
  });

  it("draws every button at the 48 px control size", async () => {
    await mountStack({ bearing: 20 });

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(9);
    // None is pressed, and only the compass adds a class after the recipe's.
    const recipe = iconButton({ size: "control", pressed: false });
    for (const found of buttons) {
      expect(found.className.startsWith(recipe)).toBe(true);
    }
  });

  it.each([
    ["Map options", "hasMapOptions"],
    ["Measure distance and area", "hasMeasure"],
    ["Directions", "hasDirections"],
    ["Draw shapes", "hasDraw"],
    ["Locate me", "hasLocate"],
    ["Settings", "hasSettings"],
  ] as const)(
    "shows %s only while it is offered, as that changes",
    async (name, offered) => {
      const element = await mountStack({ [offered]: false });
      expect(missing(name)).toBeNull();
      expect(namesIn("Map controls")).toHaveLength(5);

      await set(element, { [offered]: true });
      expect(button(name)).toBeInTheDocument();

      await set(element, { [offered]: false });
      expect(missing(name)).toBeNull();
    },
  );

  it("draws no Map controls group when no tool is offered, and keeps the zoom group", async () => {
    const element = await mountStack({
      hasMapOptions: false,
      hasMeasure: false,
      hasDirections: false,
      hasDraw: false,
      hasLocate: false,
      hasSettings: false,
    });

    expect(screen.queryByRole("group", { name: "Map controls" })).toBeNull();
    expect(namesIn("Zoom controls")).toHaveLength(2);

    await set(element, { hasDirections: true });
    expect(namesIn("Map controls")).toEqual(["Directions"]);
  });

  it("keeps the same buttons, and focus, as a tool comes and goes around them", async () => {
    const element = await mountStack({ hasMeasure: false });
    const locate = button("Locate me");
    const zoomIn = button("Zoom in");
    locate.focus();

    await set(element, { hasMeasure: true, bearing: 10 });
    await set(element, { hasMapOptions: false });

    expect(button("Locate me")).toBe(locate);
    expect(button("Zoom in")).toBe(zoomIn);
    expect(locate).toHaveFocus();
  });

  it("takes the zoom group away and brings it back as told, and says when it yielded", async () => {
    const element = await mountStack({ showZoom: false, zoomYielded: true });

    expect(screen.queryByRole("group", { name: "Zoom controls" })).toBeNull();
    expect(stack().dataset.zoomYielded).toBe("true");

    await set(element, { showZoom: true, zoomYielded: false });

    expect(namesIn("Zoom controls")).toHaveLength(2);
    expect(stack().dataset.zoomYielded).toBe("false");
  });

  it.each([
    ["Map options", "mapOptionsOpen", "mapOptionsControls"],
    ["Settings", "settingsOpen", "settingsControls"],
  ] as const)(
    "says whether what %s opens is open, and what that is",
    async (name, open, controls) => {
      const element = await mountStack();
      expect(button(name).getAttribute("aria-expanded")).toBe("false");
      expect(button(name).hasAttribute("aria-controls")).toBe(false);
      expect(button(name).hasAttribute("aria-pressed")).toBe(false);

      await set(element, { [open]: true, [controls]: "the-sheet" });

      expect(button(name).getAttribute("aria-expanded")).toBe("true");
      expect(button(name).getAttribute("aria-controls")).toBe("the-sheet");
    },
  );

  it.each([
    ["Measure distance and area", "measuring"],
    ["Directions", "directionsActive"],
    ["Draw shapes", "drawing"],
  ] as const)(
    "is a toggle that shows when %s is on, by more than colour",
    async (name, on) => {
      const element = await mountStack();
      expect(button(name).getAttribute("aria-pressed")).toBe("false");
      expect(button(name).querySelector(`.${pressedBar}`)).toBeNull();

      await set(element, { [on]: true });

      expect(button(name).getAttribute("aria-pressed")).toBe("true");
      expect(
        button(name)
          .querySelector(`.${pressedBar}`)
          ?.getAttribute("aria-hidden"),
      ).toBe("true");
      expect(element.textContent).toBe("");
      expect(
        screen
          .getAllByRole("button")
          .filter((found) => found.getAttribute("aria-pressed") === "true"),
      ).toEqual([button(name)]);
    },
  );

  it("says what Directions opens", async () => {
    const element = await mountStack();
    expect(button("Directions").hasAttribute("aria-controls")).toBe(false);

    await set(element, { directionsControls: "the-sheet" });

    expect(button("Directions").getAttribute("aria-controls")).toBe(
      "the-sheet",
    );
  });

  it.each([
    ["Map options", "toggleMapOptions"],
    ["Measure distance and area", "toggleMeasure"],
    ["Directions", "toggleDirections"],
    ["Draw shapes", "toggleDraw"],
    ["Locate me", "locate"],
    ["Settings", "toggleSettings"],
    ["Zoom in", "zoomIn"],
    ["Zoom out", "zoomOut"],
    ["Reset bearing to north", "resetBearing"],
  ] as const)(
    "reports a press of %s once, to the callback it holds now",
    async (name, callback) => {
      const calls = vi.fn();
      const element = await mountStack({ bearing: 20 });
      // Handed over after the draw: a callback never draws the element again.
      element[callback] = calls;

      button(name).click();

      expect(calls).toHaveBeenCalledOnce();
    },
  );

  it("ignores a press while a location request is under way, with a spinning loader", async () => {
    const locate = vi.fn();
    const element = await mountStack({ locate });
    expect(button("Locate me").hasAttribute("aria-busy")).toBe(false);
    expect(iconPath("Locate me")).toBe(GPS_FIX_ICON.path);

    await set(element, { locating: true });
    button("Locate me").click();

    expect(locate).not.toHaveBeenCalled();
    expect(button("Locate me").getAttribute("aria-busy")).toBe("true");
    expect(iconPath("Locate me")).toBe(CIRCLE_NOTCH_ICON.path);
  });

  it.each([
    ["Zoom in", "canZoomIn", "zoomIn"],
    ["Zoom out", "canZoomOut", "zoomOut"],
  ] as const)(
    "keeps %s focusable but inert at its limit",
    async (name, can, callback) => {
      const calls = vi.fn();
      const element = await mountStack({ [callback]: calls });
      expect(button(name).hasAttribute("aria-disabled")).toBe(false);

      await set(element, { [can]: false });
      button(name).focus();
      button(name).click();

      expect(button(name).getAttribute("aria-disabled")).toBe("true");
      expect(button(name).hasAttribute("disabled")).toBe(false);
      expect(button(name)).toHaveFocus();
      expect(calls).not.toHaveBeenCalled();
      expect(
        screen
          .getAllByRole("button")
          .filter((found) => found.getAttribute("aria-disabled") === "true"),
      ).toEqual([button(name)]);
    },
  );

  describe("the compass", () => {
    it("is absent when the map points north", async () => {
      await mountStack({ bearing: 0 });

      expect(missing("Reset bearing to north")).toBeNull();
      expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("0deg");
    });

    it("comes first, on its own surface, and turns with the bearing", async () => {
      const element = await mountStack({ bearing: 45 });

      const compass = button("Reset bearing to north");
      expect(stack().querySelector("button")).toBe(compass);
      expect(iconPath("Reset bearing to north")).toBe(
        NAVIGATION_ARROW_ICON.path,
      );
      expect(compass.className.endsWith(` ${styles.compass}`)).toBe(true);
      const frame = compass.parentElement as HTMLElement;
      expect(frame.dataset.chrome).toBe("end-stack-compass");
      expect(frame.parentElement).toBe(stack());
      expect(frame.className).toBe(
        `${surface({ variant: "floating", radius: "control" })} ${styles.compassSurface}`,
      );
      expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("45deg");

      await set(element, { bearing: 90 });
      expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("90deg");

      await set(element, { bearing: 0 });
      expect(missing("Reset bearing to north")).toBeNull();
      expect(stack().style.getPropertyValue("--chrome-bearing")).toBe("0deg");
    });
  });

  it.each([
    "map-options",
    "measure",
    "directions",
    "draw",
    "settings",
  ] as const)(
    "gives the button focus returns to for %s, and none once it goes",
    async (target) => {
      const element = await mountStack();

      const found = element.focusTargetButton(target);
      expect(found?.dataset.focusTarget).toBe(target);
      expect(found?.tagName).toBe("BUTTON");

      await set(element, {
        hasMapOptions: false,
        hasMeasure: false,
        hasDirections: false,
        hasDraw: false,
        hasSettings: false,
      });
      expect(element.focusTargetButton(target)).toBeNull();
    },
  );

  describe("the edges of the scrolling column", () => {
    /** The observers made, with what each watches and whether it was let go. */
    function watchObservers() {
      const made: {
        readonly watched: Element[];
        released: boolean;
        readonly report: () => void;
      }[] = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          readonly record: (typeof made)[number];
          constructor(report: () => void) {
            this.record = { watched: [], released: false, report };
            made.push(this.record);
          }
          observe(element: Element) {
            this.record.watched.push(element);
          }
          disconnect() {
            this.record.released = true;
          }
        },
      );
      return made;
    }

    const held = (made: ReturnType<typeof watchObservers>) =>
      made.filter((observer) => !observer.released);

    /** Gives the section more to scroll than its box holds. */
    function overflow(section: HTMLElement) {
      Object.defineProperty(section, "scrollHeight", {
        configurable: true,
        value: 400,
      });
      Object.defineProperty(section, "clientHeight", {
        configurable: true,
        value: 100,
      });
    }

    it("says what there is to scroll to, as it draws and as the column scrolls", async () => {
      const element = await mountStack();
      expect(stack().dataset.scrollMore).toBe("none");

      overflow(stack());
      await set(element, { bearing: 5 });
      expect(stack().dataset.scrollMore).toBe("below");

      stack().scrollTop = 300;
      stack().dispatchEvent(new Event("scroll"));
      expect(stack().dataset.scrollMore).toBe("above");
    });

    it("watches the column and each group drawn now, including one that appears later", async () => {
      const made = watchObservers();
      const element = await mountStack({ showZoom: false });
      expect(held(made)).toHaveLength(1);
      expect(held(made)[0]?.watched).toEqual([stack(), ...stack().children]);

      await set(element, { showZoom: true });
      expect(held(made)).toHaveLength(1);
      expect(held(made)[0]?.watched).toEqual([stack(), ...stack().children]);
      expect(stack().children).toHaveLength(2);

      await set(element, { bearing: 30 });
      expect(held(made)).toHaveLength(1);
      expect(held(made)[0]?.watched).toEqual([stack(), ...stack().children]);
      expect(stack().children).toHaveLength(3);

      const watching = made.length;
      await set(element, { bearing: 60, measuring: true });
      expect(made).toHaveLength(watching);

      await set(element, {
        hasMapOptions: false,
        hasMeasure: false,
        hasDirections: false,
        hasDraw: false,
        hasLocate: false,
        hasSettings: false,
      });
      expect(held(made)[0]?.watched).toEqual([stack(), ...stack().children]);
      expect(stack().children).toHaveLength(2);
    });

    it("lets the watch go as it leaves the page, and takes it up on its return", async () => {
      const made = watchObservers();
      const element = await mountStack();
      const section = stack();

      element.remove();
      expect(held(made)).toHaveLength(0);
      overflow(section);
      section.dispatchEvent(new Event("scroll"));
      expect(section.dataset.scrollMore).toBe("none");

      document.body.append(element);
      await element.updateComplete;
      expect(held(made)).toHaveLength(1);
      expect(section.dataset.scrollMore).toBe("below");
    });

    it("watches the new column when its words are taken away and handed back", async () => {
      const element = await mountStack();

      await set(element, { content: null });
      await set(element, { content: CONTENT });
      overflow(stack());
      stack().scrollTop = 300;
      stack().dispatchEvent(new Event("scroll"));

      expect(stack().dataset.scrollMore).toBe("above");
    });

    it("starts no watch when it is drawn after it has left the page", async () => {
      const made = watchObservers();
      const element = document.createElement(tags.endStack) as EndStackElement;
      Object.assign(element, { content: CONTENT, ...EVERY_TOOL });
      document.body.append(element);
      element.remove();

      await element.updateComplete;

      expect(held(made)).toHaveLength(0);
    });
  });
});
