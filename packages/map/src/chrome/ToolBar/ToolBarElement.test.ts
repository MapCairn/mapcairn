// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { surface } from "../../ui/Surface/Surface.css";
import * as styles from "./ToolBar.css";
import type { ToolBarElement } from "./ToolBarElement";
import type { toolBarContent } from "./toolBarContent";
import type { ToolBarTool } from "./toolBarProps";

const tags = definePrivateElements();

const CONTENT = {
  landmarkName: "Toolbar",
  layers: "Layers",
  directions: "Directions",
  draw: "Draw",
  settings: "Settings",
  commands: "Commands",
} satisfies ReturnType<typeof toolBarContent>;

function tool(more: Partial<ToolBarTool> = {}): ToolBarTool {
  return { open: false, onToggle: vi.fn(), ...more };
}

async function mountBar(
  properties: Partial<ToolBarElement> = {},
): Promise<ToolBarElement> {
  const element = document.createElement(tags.toolBar) as ToolBarElement;
  Object.assign(element, {
    content: CONTENT,
    layers: tool(),
    directions: tool(),
    draw: tool(),
    settings: tool(),
    ...properties,
  });
  return mountElement(element);
}

const names = () =>
  screen.getAllByRole("button").map((button) => button.textContent?.trim());

afterEach(unmountElements);

describe("the private tool bar element", () => {
  it("is a landmark named as it is told, in the light DOM, holding its buttons on one floating surface", async () => {
    const element = await mountBar();

    const region = screen.getByRole("region", { name: "Toolbar" });
    expect(region.tagName).toBe("SECTION");
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(region.className).toBe(
      `${surface({ variant: "floating", radius: "control" })} ${styles.bar}`,
    );
    expect(element.textContent?.replace(/\s/g, "")).toBe(
      "LayersDirectionsDrawSettings",
    );
  });

  it("holds its buttons in a scroller that says whether it has more to scroll to, so a bar cut short by the cap can be scrolled", async () => {
    const element = await mountBar();

    const scroller = screen.getByTestId("tool-bar-scroll");
    expect(scroller.className).toContain(styles.barScroller);
    expect(scroller.parentElement).toBe(screen.getByTestId("tool-bar"));
    expect(scroller.querySelectorAll("button")).toHaveLength(4);
    expect(scroller.dataset.scrollMore).toBe("none");

    // In a layout engine the content outgrows the box: the bar says so.
    Object.defineProperty(scroller, "scrollHeight", { value: 300 });
    Object.defineProperty(scroller, "clientHeight", { value: 100 });
    fireEvent.scroll(scroller);
    expect(scroller.dataset.scrollMore).toBe("below");

    element.remove();
  });

  it("draws a hidden cue straight after the scroller, so the stylesheet can show it while there is more below", async () => {
    await mountBar();

    const scroller = screen.getByTestId("tool-bar-scroll");
    const cue = screen.getByTestId("tool-bar-more");
    expect(scroller.nextElementSibling).toBe(cue);
    expect(cue.getAttribute("aria-hidden")).toBe("true");
    expect(cue.textContent).toBe("");
  });

  it("draws nothing before it is handed its words, and nothing while no tool is offered", async () => {
    const element = await mountElement(
      document.createElement(tags.toolBar) as ToolBarElement,
    );
    expect(element.querySelector("section")).toBeNull();

    const none = await mountBar({
      layers: undefined,
      directions: undefined,
      draw: undefined,
      settings: undefined,
    });
    expect(none.querySelector("section")).toBeNull();
  });

  it("shows each button with a visible label that is its name, in the order Layers, Directions, Draw, Settings", async () => {
    await mountBar();

    expect(names()).toEqual(["Layers", "Directions", "Draw", "Settings"]);
    for (const name of ["Layers", "Directions", "Draw", "Settings"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it.each([
    ["Layers", "layers"],
    ["Directions", "directions"],
    ["Draw", "draw"],
    ["Settings", "settings"],
  ] as const)(
    "leaves the %s button out when the host does not offer it",
    async (name, key) => {
      await mountBar({ [key]: undefined });

      expect(screen.queryByRole("button", { name })).toBeNull();
      expect(screen.getAllByRole("button")).toHaveLength(3);
    },
  );

  it("calls a button's own toggle on a press", async () => {
    const layers = tool();
    const settings = tool();
    await mountBar({ layers, settings });

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(settings.onToggle).toHaveBeenCalledOnce();
    expect(layers.onToggle).not.toHaveBeenCalled();
  });

  it("says Layers, Directions and Settings are expanded while their panel is open, and Draw pressed", async () => {
    await mountBar({
      layers: tool({ open: true, controls: "sheet" }),
      directions: tool({ open: true, controls: "sheet" }),
      draw: tool({ open: true }),
      settings: tool({ open: false, controls: "sheet" }),
    });

    const layers = screen.getByRole("button", { name: "Layers" });
    expect(layers).toHaveAttribute("aria-expanded", "true");
    expect(layers).toHaveAttribute("aria-controls", "sheet");
    expect(layers).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Settings" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const directions = screen.getByRole("button", { name: "Directions" });
    expect(directions).toHaveAttribute("aria-expanded", "true");
    expect(directions).not.toHaveAttribute("aria-pressed");
    expect(directions).toHaveAttribute("aria-controls", "sheet");
    expect(screen.getByRole("button", { name: "Draw" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Draw" })).not.toHaveAttribute(
      "aria-controls",
    );
  });

  it("draws only an icon and a label in each button, so an open tool is marked by its label's own style", async () => {
    await mountBar({ layers: tool({ open: true }) });

    for (const name of ["Layers", "Settings"]) {
      const button = screen.getByRole("button", { name });
      expect([...button.children].map((child) => child.localName)).toEqual([
        "svg",
        "span",
      ]);
    }
  });

  it("names the control focus returns to on each button, with Layers as layers", async () => {
    const element = await mountBar();

    expect(element.focusTargetButton("layers")).toBe(
      screen.getByRole("button", { name: "Layers" }),
    );
    expect(element.focusTargetButton("directions")).toBe(
      screen.getByRole("button", { name: "Directions" }),
    );
    expect(element.focusTargetButton("draw")).toBe(
      screen.getByRole("button", { name: "Draw" }),
    );
    expect(element.focusTargetButton("settings")).toBe(
      screen.getByRole("button", { name: "Settings" }),
    );
    expect(element.focusTargetButton("search")).toBeNull();
  });

  describe("the Commands button", () => {
    const commands = (inPill = false) => ({
      inPill,
      keyShortcuts: "Control+K",
      onOpen: vi.fn(),
    });

    it("is drawn after Settings, with an icon above its label", async () => {
      await mountBar({ commands: commands() });

      expect(names()).toEqual([
        "Layers",
        "Directions",
        "Draw",
        "Settings",
        "Commands",
      ]);
      const button = screen.getByRole("button", { name: "Commands" });
      expect([...button.children].map((child) => child.localName)).toEqual([
        "svg",
        "span",
      ]);
    });

    it("says it opens a dialog and names its shortcut, and is neither expanded nor pressed", async () => {
      await mountBar({ commands: commands() });

      const button = screen.getByRole("button", { name: "Commands" });
      expect(button).toHaveAttribute("aria-haspopup", "dialog");
      expect(button).toHaveAttribute("aria-keyshortcuts", "Control+K");
      expect(button).not.toHaveAttribute("aria-expanded");
      expect(button).not.toHaveAttribute("aria-pressed");
    });

    it("takes focus, then opens the palette, on a press", async () => {
      const given = commands();
      await mountBar({ commands: given });
      const button = screen.getByRole("button", { name: "Commands" });
      given.onOpen.mockImplementation(() =>
        expect(document.activeElement).toBe(button),
      );

      fireEvent.click(button);

      expect(given.onOpen).toHaveBeenCalledOnce();
    });

    it("is left out of a wide chrome only when the search pill draws one too", async () => {
      await mountBar({ commands: commands(true) });
      expect(screen.getByRole("button", { name: "Commands" })).toHaveClass(
        styles.commandsLeftOutWhenWide,
      );

      unmountElements();
      await mountBar({ commands: commands(false) });
      expect(screen.getByRole("button", { name: "Commands" })).not.toHaveClass(
        styles.commandsLeftOutWhenWide,
      );
    });

    it("is not a focus target, which the palette's own focus return replaces", async () => {
      const element = await mountBar({ commands: commands() });

      expect(element.querySelectorAll("[data-focus-target]")).toHaveLength(4);
    });

    it("is the only button of a bar with no other tool", async () => {
      await mountBar({
        layers: undefined,
        directions: undefined,
        draw: undefined,
        settings: undefined,
        commands: commands(),
      });

      expect(names()).toEqual(["Commands"]);
    });

    it("is left out when the host does not offer it", async () => {
      await mountBar();

      expect(screen.queryByRole("button", { name: "Commands" })).toBeNull();
    });
  });

  it("keeps the same button node while the tool stays offered", async () => {
    const element = await mountBar();
    const before = screen.getByRole("button", { name: "Draw" });

    element.draw = tool({ open: true });
    await element.updateComplete;

    expect(screen.getByRole("button", { name: "Draw" })).toBe(before);
  });
});
