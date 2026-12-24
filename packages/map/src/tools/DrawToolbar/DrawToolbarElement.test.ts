// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DrawKeyEvent,
  type DrawKind,
  FakeMessageCatalog,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { TRASH_ICON, X_ICON } from "../../lit/icons.generated";
import { mirroredInRtl } from "../../ui/Icon/Icon.css";
import { iconButton } from "../../ui/IconButton/IconButton.css";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { iconTarget, joiner, primaryLabel } from "./DrawToolbar.css";
import type { DrawToolbarElement } from "./DrawToolbarElement";
import { type DrawGroupKind, drawToolbarContent } from "./drawToolbarContent";

const tags = definePrivateElements();
const content = drawToolbarContent(new FakeMessageCatalog(), "Drawing");

interface ToolbarProperties {
  readonly content?: typeof content;
  readonly mode?: DrawKind;
  readonly status?: string;
  readonly measure?: string;
  readonly issue?: string;
  readonly drawing?: boolean;
  readonly selected?: boolean;
  readonly vertexSelected?: boolean;
  readonly canRemovePoint?: boolean;
  readonly canUndo?: boolean;
  readonly canRedo?: boolean;
  readonly groupKind?: DrawGroupKind;
  readonly groupLabel?: string;
  readonly groupCaption?: string;
  readonly direction?: "ltr" | "rtl";
}

interface ToolbarCallbacks {
  setMode?: (kind: DrawKind) => void;
  addPoint?: () => void;
  undo?: () => void;
  redo?: () => void;
  cancel?: () => void;
  deleteSelected?: () => void;
  openShapes?: () => void;
  finish?: () => void;
  done?: () => void;
  stepVertex?: (delta: 1 | -1) => void;
  insertPoint?: () => void;
  removePoint?: () => void;
  scaleRadius?: (factor: number) => void;
  radiusToCenter?: () => void;
  keyCommand?: (event: DrawKeyEvent) => boolean;
}

function create(
  properties: ToolbarProperties = {},
  callbacks: ToolbarCallbacks = {},
): DrawToolbarElement {
  const element = document.createElement(tags.draw) as DrawToolbarElement;
  element.content = properties.content ?? content;
  element.mode = properties.mode ?? "polygon";
  element.status = properties.status ?? "Nothing drawn yet";
  element.measure = properties.measure ?? "";
  element.issue = properties.issue ?? "";
  element.drawing = properties.drawing ?? false;
  element.selected = properties.selected ?? false;
  element.vertexSelected = properties.vertexSelected ?? false;
  element.canRemovePoint = properties.canRemovePoint ?? true;
  element.canUndo = properties.canUndo ?? false;
  element.canRedo = properties.canRedo ?? false;
  element.groupKind = properties.groupKind ?? "none";
  element.groupLabel = properties.groupLabel ?? "";
  element.groupCaption = properties.groupCaption ?? "";
  element.direction = properties.direction ?? "ltr";
  Object.assign(element, callbacks);
  return element;
}

async function mountToolbar(
  properties: ToolbarProperties = {},
  callbacks: ToolbarCallbacks = {},
): Promise<DrawToolbarElement> {
  const element = await mountElement(create(properties, callbacks));
  await settled(element);
  return element;
}

/** The element and the switch it draws a microtask later. */
async function settled(element: DrawToolbarElement): Promise<void> {
  await element.updateComplete;
  const group = element.querySelector("[role=radiogroup]") as
    | (HTMLElement & { updateComplete?: Promise<boolean> })
    | null;
  await group?.updateComplete;
}

const button = (name: string) => screen.getByRole("button", { name });
const radio = (name: string) => screen.getByRole("radio", { name });
const toolbar = () => screen.getByTestId("draw-toolbar");

/** Gives a jsdom element the geometry of a scroll container. */
function sizeOf(
  element: HTMLElement,
  sizes: { scrollTop: number; clientHeight: number; scrollHeight: number },
): void {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(element, key, { value, configurable: true });
  }
}

describe("the private draw toolbar element", () => {
  afterEach(unmountElements);

  it("is a landmark named by the content, with the toolbar inside it, drawn in the light DOM", async () => {
    const element = await mountToolbar();

    const region = screen.getByRole("region", { name: "Drawing" });
    expect(region.tagName).toBe("SECTION");
    expect(region.parentElement).toBe(element);
    expect(region.getAttribute("data-chrome")).toBe("draw-toolbar");
    expect(screen.getByRole("toolbar", { name: "Draw" })).toBe(toolbar());
    expect(region).toContainElement(toolbar());
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("is named under a free numbered tag", async () => {
    const element = await mountToolbar();

    expect(tags.draw).toMatch(/^mapcairn-draw-\d+$/);
    expect(element.localName).toBe(tags.draw);
  });

  it("binds no style: the only inline style is the one the switch sets on its own group", async () => {
    const element = await mountToolbar({
      issue: "Edges cross",
      groupKind: "path",
      groupLabel: "3 points",
      drawing: false,
    });

    const styled = [...element.querySelectorAll("[style]")].filter(
      (node) => node.getAttribute("role") !== "radiogroup",
    );
    expect(styled).toHaveLength(0);
  });

  describe("the shape switch", () => {
    it("has the four kinds, named Shape to draw, with the mode it was given chosen", async () => {
      await mountToolbar({ mode: "circle" });

      const group = screen.getByRole("radiogroup", { name: "Shape to draw" });
      expect(group.getAttribute("data-testid")).toBe("draw-mode");
      expect(
        within(group)
          .getAllByRole("radio")
          .map((item) => item.textContent?.trim()),
      ).toEqual(["Line", "Area", "Circle", "Point"]);
      expect(radio("Circle").getAttribute("aria-checked")).toBe("true");
      expect(radio("Area").getAttribute("aria-checked")).toBe("false");
      expect(radio("Line").getAttribute("data-testid")).toBe("draw-mode-line");
    });

    it("reports a kind a person picks and leaves the choice to its parent", async () => {
      const setMode = vi.fn();
      const element = await mountToolbar({}, { setMode });

      fireEvent.click(radio("Circle"));
      await settled(element);

      expect(setMode).toHaveBeenCalledExactlyOnceWith("circle");
      expect(radio("Area").getAttribute("aria-checked")).toBe("true");
    });

    it("draws the chosen kind again when its parent changes it", async () => {
      const element = await mountToolbar({ mode: "polygon" });

      element.mode = "line";
      await settled(element);

      expect(radio("Line").getAttribute("aria-checked")).toBe("true");
    });

    it("hands the switch the page's reading direction", async () => {
      await mountToolbar({ direction: "rtl" });

      expect(
        screen
          .getByRole("radiogroup", { name: "Shape to draw" })
          .getAttribute("dir"),
      ).toBe("rtl");
    });

    it("takes the focus to the chosen shape when the selected shape's controls go from under it", async () => {
      const element = await mountToolbar({ groupKind: "path", selected: true });
      screen.getByTestId("draw-vertex-next").focus();

      element.groupKind = "none";
      element.selected = false;
      await settled(element);

      expect(document.activeElement).toBe(radio("Area"));
    });

    it("takes the focus to the chosen shape when a path's controls give way to a circle's", async () => {
      const element = await mountToolbar({ groupKind: "path", selected: true });
      screen.getByTestId("draw-vertex-next").focus();

      element.groupKind = "circle";
      await settled(element);

      expect(document.activeElement).toBe(radio("Area"));
    });

    it("still takes the focus on when the controls were drawn again before they went", async () => {
      const element = await mountToolbar({ groupKind: "path", selected: true });
      screen.getByTestId("draw-vertex-next").focus();
      element.groupCaption = "Point 2";
      await settled(element);
      expect(document.activeElement).toBe(
        screen.getByTestId("draw-vertex-next"),
      );

      element.groupKind = "none";
      await settled(element);

      expect(document.activeElement).toBe(radio("Area"));
    });

    it("leaves the focus alone when a person had left those controls for the page", async () => {
      const element = await mountToolbar({ groupKind: "path", selected: true });
      screen.getByTestId("draw-vertex-next").focus();
      screen.getByTestId("draw-vertex-next").blur();

      element.groupKind = "none";
      await settled(element);

      expect(document.activeElement).toBe(document.body);
    });

    it("leaves the focus alone when those controls go and it was elsewhere", async () => {
      const element = await mountToolbar({ groupKind: "path", selected: true });
      screen.getByTestId("draw-vertex-next").focus();
      screen.getByTestId("draw-done").focus();

      element.groupKind = "none";
      await settled(element);

      expect(document.activeElement).toBe(screen.getByTestId("draw-done"));
    });

    it("keeps the same switch node across renders, so it keeps its focus", async () => {
      const element = await mountToolbar();
      const group = screen.getByRole("radiogroup", { name: "Shape to draw" });
      radio("Line").focus();

      element.status = "Polygon 1, 2 points";
      element.drawing = true;
      await settled(element);

      expect(screen.getByRole("radiogroup", { name: "Shape to draw" })).toBe(
        group,
      );
      expect(document.activeElement).toBe(radio("Line"));
    });
  });

  describe("the layout", () => {
    it("keeps the primary button alone in a footer outside the scrolling controls, so no fade lies over Done", async () => {
      await mountToolbar({ issue: "Edges cross", measure: "1 ha" });

      const scroller = screen.getByTestId("draw-toolbar-scroll");
      const footer = screen.getByTestId("draw-toolbar-footer");
      const done = screen.getByTestId("draw-done");
      expect(footer).toContainElement(done);
      expect(scroller).not.toContainElement(done);
      expect(footer.querySelectorAll("button")).toHaveLength(1);
      for (const scrolling of [
        screen.getByTestId("draw-status"),
        screen.getByTestId("draw-measure"),
        screen.getByTestId("draw-issue"),
        screen.getByTestId("draw-mode"),
        screen.getByTestId("draw-add-point"),
        screen.getByTestId("draw-shapes"),
      ]) {
        expect(scroller).toContainElement(scrolling);
        expect(footer).not.toContainElement(scrolling);
      }
    });

    it("draws a hidden cue between the scroller and the footer, for the stylesheet to show while there is more below", async () => {
      await mountToolbar();

      const cue = screen.getByTestId("draw-toolbar-more");
      expect(cue.previousElementSibling).toBe(
        screen.getByTestId("draw-toolbar-scroll"),
      );
      expect(cue.nextElementSibling).toBe(
        screen.getByTestId("draw-toolbar-footer"),
      );
      expect(cue.getAttribute("aria-hidden")).toBe("true");
      expect(cue.textContent).toBe("");
    });

    it("puts the readout and the Shapes button first, above the shape switch", async () => {
      await mountToolbar({ measure: "1 ha" });

      const scroller = screen.getByTestId("draw-toolbar-scroll");
      const header = scroller.firstElementChild;
      expect(header).toContainElement(screen.getByTestId("draw-status"));
      expect(header).toContainElement(screen.getByTestId("draw-shapes"));
      expect(header).not.toContainElement(screen.getByTestId("draw-mode"));
    });
  });

  describe("the readout", () => {
    it("shows the name of the shape, and no measures until there are some", async () => {
      await mountToolbar({ status: "Polygon 1, 3 points" });

      expect(screen.getByTestId("draw-status").textContent).toBe(
        "Polygon 1, 3 points",
      );
      expect(screen.queryByTestId("draw-measure")).toBeNull();
    });

    it("puts a zero-size comma in the name's own text flow when there are measures, so a screen reader hears a pause and no space falls before it", async () => {
      const element = await mountToolbar({
        status: "Polygon 1, 3 points",
        measure: "6.9 ha · 1.21 km",
      });

      const status = screen.getByTestId("draw-status");
      expect(status.textContent).toBe("Polygon 1, 3 points");
      const hidden = status.nextElementSibling;
      expect(hidden?.textContent).toBe(", ");
      expect(hidden?.className).toBe(joiner);
      expect(status.parentElement?.parentElement).toBe(
        screen.getByTestId("draw-measure").parentElement,
      );
      expect(status.closest("p")?.textContent).toBe(
        "Polygon 1, 3 points, 6.9 ha · 1.21 km",
      );

      element.measure = "";
      await settled(element);
      expect(screen.queryByTestId("draw-measure")).toBeNull();
      expect(status.closest("p")?.textContent).toBe("Polygon 1, 3 points");
    });

    it("says nothing aloud of its own", async () => {
      await mountToolbar({ measure: "1 ha", issue: "Edges cross" });

      expect(toolbar().querySelector("[aria-live]")).toBeNull();
      expect(toolbar().querySelector("[role=status], [role=alert]")).toBeNull();
    });
  });

  describe("the issue", () => {
    it("is shown with an icon, so it never rests on color, and gone when empty", async () => {
      const element = await mountToolbar({ issue: "Edges cross" });

      const issue = screen.getByTestId("draw-issue");
      expect(issue.textContent).toBe("Edges cross");
      expect(issue.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
        "true",
      );

      element.issue = "";
      await settled(element);
      expect(screen.queryByTestId("draw-issue")).toBeNull();
    });
  });

  describe("the buttons", () => {
    it("adds a point at the map center, and says Move point while a point is selected", async () => {
      const addPoint = vi.fn();
      const element = await mountToolbar({}, { addPoint });

      fireEvent.click(button("Add point at map center"));
      expect(addPoint).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByRole("button", { name: "Move point to map center" }),
      ).toBeNull();

      element.vertexSelected = true;
      await settled(element);
      expect(
        screen.queryByRole("button", { name: "Add point at map center" }),
      ).toBeNull();
      fireEvent.click(button("Move point to map center"));
      expect(addPoint).toHaveBeenCalledTimes(2);
      expect(button("Move point to map center").dataset.testid).toBe(
        "draw-add-point",
      );
    });

    it("disables undo and redo until there is something to do, and each calls its own callback once there is", async () => {
      const undo = vi.fn();
      const redo = vi.fn();
      const element = await mountToolbar({}, { undo, redo });

      for (const name of ["Undo", "Redo"]) {
        const target = button(name);
        expect(target.getAttribute("aria-disabled")).toBe("true");
        fireEvent.click(target);
        target.focus();
        expect(document.activeElement).toBe(target);
      }
      expect(undo).not.toHaveBeenCalled();
      expect(redo).not.toHaveBeenCalled();

      element.canUndo = true;
      await settled(element);
      expect(button("Undo").hasAttribute("aria-disabled")).toBe(false);
      expect(button("Redo").getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(button("Undo"));
      expect(undo).toHaveBeenCalledTimes(1);
      expect(redo).not.toHaveBeenCalled();

      element.canRedo = true;
      await settled(element);
      fireEvent.click(button("Redo"));
      expect(redo).toHaveBeenCalledTimes(1);
      expect(undo).toHaveBeenCalledTimes(1);
      expect(button("Undo").dataset.testid).toBe("draw-undo");
      expect(button("Redo").dataset.testid).toBe("draw-redo");
    });

    it("is one button for Cancel and Delete, disabled until there is a shape, that stays the same node", async () => {
      const cancel = vi.fn();
      const deleteSelected = vi.fn();
      const element = await mountToolbar({}, { cancel, deleteSelected });
      const remove = screen.getByTestId("draw-remove");
      expect(remove.getAttribute("aria-label")).toBe("Delete shape");
      expect(remove.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(remove);
      expect(cancel).not.toHaveBeenCalled();
      expect(deleteSelected).not.toHaveBeenCalled();

      element.selected = true;
      await settled(element);
      expect(remove.hasAttribute("aria-disabled")).toBe(false);
      fireEvent.click(remove);
      expect(deleteSelected).toHaveBeenCalledTimes(1);
      expect(cancel).not.toHaveBeenCalled();

      element.drawing = true;
      element.selected = false;
      await settled(element);
      expect(screen.getByTestId("draw-remove")).toBe(remove);
      expect(remove.getAttribute("aria-label")).toBe("Cancel shape");
      expect(remove.hasAttribute("aria-disabled")).toBe(false);
      fireEvent.click(remove);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(deleteSelected).toHaveBeenCalledTimes(1);
    });

    it("says why Undo, Redo and Delete shape do nothing, in a description that goes when they can act", async () => {
      const element = await mountToolbar();
      const reasonOf = (testId: string) => {
        const id = screen.getByTestId(testId).getAttribute("aria-describedby");
        return id === null ? null : document.getElementById(id)?.textContent;
      };
      expect(reasonOf("draw-undo")).toBe("Nothing to undo");
      expect(reasonOf("draw-redo")).toBe("Nothing to redo");
      expect(reasonOf("draw-remove")).toBe("Select a shape first");

      element.canUndo = true;
      element.canRedo = true;
      element.selected = true;
      await settled(element);
      for (const testId of ["draw-undo", "draw-redo", "draw-remove"]) {
        expect(
          screen.getByTestId(testId).hasAttribute("aria-describedby"),
        ).toBe(false);
      }

      element.selected = false;
      element.drawing = true;
      await settled(element);
      expect(
        screen.getByTestId("draw-remove").hasAttribute("aria-describedby"),
      ).toBe(false);
    });

    it("keeps a described button focusable and gives two toolbars on a page their own descriptions", async () => {
      const first = await mountToolbar();
      const second = await mountToolbar();
      for (const testId of ["draw-undo", "draw-redo", "draw-remove"]) {
        const controls = [first, second].map(
          (element) =>
            element.querySelector(`[data-testid=${testId}]`) as HTMLElement,
        );
        for (const control of controls) {
          expect(control.getAttribute("aria-disabled")).toBe("true");
          expect(control.hasAttribute("disabled")).toBe(false);
          control.focus();
          expect(document.activeElement).toBe(control);
        }
        const [one, other] = controls.map((control, index) => {
          const id = control.getAttribute("aria-describedby") ?? "";
          const owner = [first, second][index] as HTMLElement;
          expect(owner.querySelector(`[id="${id}"]`)).not.toBeNull();
          return id;
        });
        expect(one).not.toBe("");
        expect(one).not.toBe(other);
      }
    });

    it("draws a cross while a shape is being drawn and a bin otherwise", async () => {
      const element = await mountToolbar();
      const icon = () =>
        screen
          .getByTestId("draw-remove")
          .querySelector("path")
          ?.getAttribute("d");
      expect(icon()).toBe(TRASH_ICON.path);

      element.drawing = true;
      await settled(element);

      expect(icon()).toBe(X_ICON.path);
    });

    it("opens the list of shapes, and names itself as the control focus comes back to", async () => {
      const openShapes = vi.fn();
      const element = await mountToolbar({}, { openShapes });

      fireEvent.click(button("Shapes and export"));

      expect(openShapes).toHaveBeenCalledTimes(1);
      expect(element.shapesButton).toBe(button("Shapes and export"));
      expect(element.shapesButton?.dataset.focusTarget).toBe("draw-shapes");
      expect(element.shapesButton?.dataset.testid).toBe("draw-shapes");
    });

    it("has no shapes button before it has drawn", () => {
      expect(create().shapesButton).toBeNull();
    });

    it("is one button for Done and Finish, so focus stays on it when it changes", async () => {
      const done = vi.fn();
      const finish = vi.fn();
      const element = await mountToolbar({}, { done, finish });
      const primary = screen.getByTestId("draw-done");
      expect(primary.textContent?.trim()).toBe("Done");
      expect(primary.querySelector("svg")).not.toBeNull();
      fireEvent.click(primary);
      expect(done).toHaveBeenCalledTimes(1);
      expect(finish).not.toHaveBeenCalled();
      primary.focus();

      element.drawing = true;
      await settled(element);
      expect(screen.getByTestId("draw-done")).toBe(primary);
      expect(document.activeElement).toBe(primary);
      expect(primary.textContent?.trim()).toBe("Finish");
      expect(primary.querySelector("svg")).not.toBeNull();
      fireEvent.click(primary);
      expect(finish).toHaveBeenCalledTimes(1);
      expect(done).toHaveBeenCalledTimes(1);
    });

    it("reserves the room of the other label, so the button keeps its width when the label changes", async () => {
      const element = await mountToolbar();
      const label = () =>
        screen.getByTestId("draw-done").querySelector(`.${primaryLabel}`);
      expect(label()?.getAttribute("data-reserve")).toBe("Finish");

      element.drawing = true;
      await settled(element);
      expect(label()?.getAttribute("data-reserve")).toBe("Done");
    });

    it("shows the words Add point, Undo, Shapes and Done on their buttons, and only an icon on Redo and Delete", async () => {
      await mountToolbar();

      const visible = (name: string) => button(name).textContent?.trim();
      expect(visible("Add point at map center")).toBe("Add point");
      expect(visible("Undo")).toBe("Undo");
      expect(visible("Shapes and export")).toBe("Shapes");
      expect(visible("Done")).toBe("Done");
      expect(visible("Redo")).toBe("");
      expect(visible("Delete shape")).toBe("");
    });

    it("says Move point on the add point button while a point is selected", async () => {
      await mountToolbar({ vertexSelected: true });

      expect(button("Move point to map center").textContent?.trim()).toBe(
        "Move point",
      );
    });

    it("draws the icon buttons at the control size", async () => {
      await mountToolbar({
        groupKind: "path",
        vertexSelected: true,
        canRemovePoint: true,
        groupLabel: "3 points",
      });

      for (const name of [
        "Redo",
        "Delete shape",
        "Previous point",
        "Next point",
      ]) {
        expect(button(name).className).toBe(
          `${iconButton({ size: "control", pressed: false })} ${iconTarget}`,
        );
      }
    });

    it("puts words on every button of the selected shape's group that is not a plain arrow, each inside the button's name", async () => {
      const element = await mountToolbar({
        groupKind: "path",
        vertexSelected: true,
        canRemovePoint: true,
        groupLabel: "Point 2 of 3",
      });

      const visible = (name: string) => button(name).textContent?.trim();
      expect(visible("Add after this point, at the map center")).toBe(
        "Add after",
      );
      expect(visible("Remove point")).toBe("Remove");

      element.groupKind = "circle";
      await settled(element);
      expect(visible("Smaller radius")).toBe("Smaller");
      expect(visible("Larger radius")).toBe("Larger");
      expect(visible("Set radius to map center")).toBe("Center");

      for (const control of toolbar().querySelectorAll("button")) {
        const words = control.textContent?.trim().toLowerCase() ?? "";
        const name = control.getAttribute("aria-label")?.toLowerCase();
        if (words !== "" && name !== undefined) {
          expect(name, `the name of "${words}"`).toContain(words);
        }
      }
    });

    it("flips only the arrows that point along the reading direction", async () => {
      await mountToolbar({
        groupKind: "path",
        vertexSelected: true,
        groupLabel: "3 points",
      });

      const flipped = (name: string) =>
        button(name).querySelector("svg")?.getAttribute("class") ?? "";
      for (const name of ["Undo", "Redo", "Previous point", "Next point"]) {
        expect(flipped(name)).toContain(mirroredInRtl);
      }
      for (const name of [
        "Move point to map center",
        "Delete shape",
        "Shapes and export",
        "Remove point",
      ]) {
        expect(flipped(name)).not.toContain(mirroredInRtl);
      }
    });

    it("never disables add point, shapes or the primary button", async () => {
      await mountToolbar();

      for (const name of [
        "Add point at map center",
        "Shapes and export",
        "Done",
      ]) {
        expect(button(name).hasAttribute("aria-disabled")).toBe(false);
      }
    });

    it("does nothing when a callback was never set", async () => {
      await mountToolbar({
        selected: true,
        canUndo: true,
        canRedo: true,
        vertexSelected: true,
        groupKind: "path",
        groupLabel: "3 points",
      });

      for (const name of [
        "Move point to map center",
        "Undo",
        "Redo",
        "Delete shape",
        "Shapes and export",
        "Done",
        "Previous point",
        "Next point",
        "Add after this point, at the map center",
        "Remove point",
      ]) {
        expect(() => fireEvent.click(button(name))).not.toThrow();
      }
      expect(() => fireEvent.click(radio("Circle"))).not.toThrow();
      const undoKey = new KeyboardEvent("keydown", {
        key: "z",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      expect(() => button("Undo").dispatchEvent(undoKey)).not.toThrow();
      expect(undoKey.defaultPrevented).toBe(false);
    });
  });

  describe("the selected shape's group", () => {
    it("is not drawn without one", async () => {
      await mountToolbar({ groupKind: "none" });

      expect(screen.queryByTestId("draw-selected-group")).toBeNull();
    });

    it("is a fieldset named by its label for a path, with step, add and remove buttons", async () => {
      const stepVertex = vi.fn();
      const insertPoint = vi.fn();
      const removePoint = vi.fn();
      await mountToolbar(
        {
          groupKind: "path",
          groupLabel: "Point 1 of 3",
          vertexSelected: true,
          canRemovePoint: true,
        },
        { stepVertex, insertPoint, removePoint },
      );

      const group = screen.getByTestId("draw-selected-group");
      expect(group.tagName).toBe("FIELDSET");
      expect(group.hasAttribute("data-draw-group")).toBe(true);
      expect(screen.getByRole("group", { name: "Point 1 of 3" })).toBe(group);
      expect(screen.getByTestId("draw-selected-label").textContent).toBe(
        "Point 1 of 3",
      );

      fireEvent.click(button("Previous point"));
      expect(stepVertex).toHaveBeenLastCalledWith(-1);
      fireEvent.click(button("Next point"));
      expect(stepVertex).toHaveBeenLastCalledWith(1);
      fireEvent.click(button("Add after this point, at the map center"));
      expect(insertPoint).toHaveBeenCalledTimes(1);
      fireEvent.click(button("Remove point"));
      expect(removePoint).toHaveBeenCalledTimes(1);
      expect(stepVertex).toHaveBeenCalledTimes(2);
      expect(button("Previous point").dataset.testid).toBe("draw-vertex-prev");
      expect(button("Next point").dataset.testid).toBe("draw-vertex-next");
      expect(
        button("Add after this point, at the map center").dataset.testid,
      ).toBe("draw-vertex-insert");
      expect(button("Remove point").dataset.testid).toBe("draw-vertex-remove");
      expect(screen.queryByTestId("draw-radius-larger")).toBeNull();
    });

    it("always draws the add after and remove buttons, disabled with a reason while no point is selected, and steps whatever is selected", async () => {
      const stepVertex = vi.fn();
      const insertPoint = vi.fn();
      const removePoint = vi.fn();
      const element = await mountToolbar(
        { groupKind: "path", groupLabel: "3 points" },
        { stepVertex, insertPoint, removePoint },
      );

      const insert = button("Add after this point, at the map center");
      const remove = button("Remove point");
      expect(insert.textContent?.trim()).toBe("Add after");
      for (const control of [insert, remove]) {
        expect(control.getAttribute("aria-disabled")).toBe("true");
        const reason = screen.getByTestId("draw-point-reason");
        expect(control.getAttribute("aria-describedby")).toBe(reason.id);
        expect(reason.textContent).toBe("Select a point first");
        fireEvent.click(control);
      }
      expect(insertPoint).not.toHaveBeenCalled();
      expect(removePoint).not.toHaveBeenCalled();
      fireEvent.click(button("Next point"));
      expect(stepVertex).toHaveBeenCalledWith(1);

      element.vertexSelected = true;
      element.canRemovePoint = true;
      await settled(element);
      expect(remove.hasAttribute("aria-disabled")).toBe(false);
      expect(insert.hasAttribute("aria-disabled")).toBe(false);
      expect(screen.queryByTestId("draw-point-reason")).toBeNull();
      fireEvent.click(remove);
      fireEvent.click(insert);
      expect(removePoint).toHaveBeenCalledTimes(1);
      expect(insertPoint).toHaveBeenCalledTimes(1);
    });

    it("disables remove, with the reason, when the shape has the fewest points it can keep, and add after still works", async () => {
      const insertPoint = vi.fn();
      const removePoint = vi.fn();
      await mountToolbar(
        {
          groupKind: "path",
          groupLabel: "Point 1 of 3",
          vertexSelected: true,
          canRemovePoint: false,
        },
        { insertPoint, removePoint },
      );

      const remove = button("Remove point");
      expect(remove.getAttribute("aria-disabled")).toBe("true");
      expect(screen.getByTestId("draw-point-reason").textContent).toBe(
        "A line keeps two points, an area three",
      );
      fireEvent.click(remove);
      fireEvent.click(button("Add after this point, at the map center"));
      expect(removePoint).not.toHaveBeenCalled();
      expect(insertPoint).toHaveBeenCalledTimes(1);
    });

    it("names the group for assistive technology only, and shows one line above the buttons: the selected point, or the reason they wait", async () => {
      const element = await mountToolbar({
        groupKind: "path",
        groupLabel: "3 points",
      });
      const label = screen.getByTestId("draw-selected-label");
      expect(label.className).toBe(visuallyHidden);
      expect(screen.queryByTestId("draw-point-caption")).toBeNull();
      expect(screen.getByTestId("draw-point-reason").textContent).toBe(
        "Select a point first",
      );

      element.vertexSelected = true;
      element.canRemovePoint = true;
      element.groupLabel = "Point 2 of 3";
      element.groupCaption = "Point 2 of 3";
      await settled(element);
      expect(screen.queryByTestId("draw-point-reason")).toBeNull();
      const caption = screen.getByTestId("draw-point-caption");
      expect(caption.textContent).toBe("Point 2 of 3");
      // The group's name says it for assistive technology, so the caption is for the eye alone.
      expect(caption.getAttribute("aria-hidden")).toBe("true");
      expect(screen.getByRole("group", { name: "Point 2 of 3" })).toBeTruthy();
    });

    it("shows no line above a circle's buttons", async () => {
      await mountToolbar({ groupKind: "circle", groupLabel: "Radius" });

      expect(screen.queryByTestId("draw-point-caption")).toBeNull();
      expect(screen.queryByTestId("draw-point-reason")).toBeNull();
    });

    it("has the three radius buttons for a circle, and no point buttons", async () => {
      const scaleRadius = vi.fn();
      const radiusToCenter = vi.fn();
      await mountToolbar(
        { groupKind: "circle", groupLabel: "Radius" },
        { scaleRadius, radiusToCenter },
      );

      expect(screen.getByTestId("draw-selected-label").textContent).toBe(
        "Radius",
      );
      fireEvent.click(button("Smaller radius"));
      expect(scaleRadius).toHaveBeenLastCalledWith(1 / 1.1);
      fireEvent.click(button("Larger radius"));
      expect(scaleRadius).toHaveBeenLastCalledWith(1.1);
      expect(scaleRadius).toHaveBeenCalledTimes(2);
      fireEvent.click(button("Set radius to map center"));
      expect(radiusToCenter).toHaveBeenCalledTimes(1);
      expect(button("Smaller radius").dataset.testid).toBe(
        "draw-radius-smaller",
      );
      expect(button("Larger radius").dataset.testid).toBe("draw-radius-larger");
      expect(button("Set radius to map center").dataset.testid).toBe(
        "draw-radius-center",
      );
      expect(screen.queryByRole("button", { name: "Next point" })).toBeNull();
    });

    it("swaps from the path buttons to the radius buttons when the kind of group changes", async () => {
      const element = await mountToolbar({
        groupKind: "path",
        groupLabel: "3 points",
      });

      element.groupKind = "circle";
      element.groupLabel = "Radius";
      await settled(element);

      expect(screen.queryByRole("button", { name: "Next point" })).toBeNull();
      expect(button("Larger radius")).toBeTruthy();
    });
  });

  describe("the hint", () => {
    it("is the hint of the chosen kind, and follows it", async () => {
      const element = await mountToolbar({ mode: "polygon" });
      expect(screen.getByText(/add corners/)).toBeTruthy();

      element.mode = "circle";
      await settled(element);
      expect(screen.getByText(/a point on the edge/)).toBeTruthy();
    });

    it("never names the primary button, so it agrees with it whether it reads Finish or Done", () => {
      for (const hint of Object.values(content.hints)) {
        expect(hint).not.toMatch(/Finish|Done/);
      }
    });

    it("is the selected shape's hint while one is selected and none is being drawn", async () => {
      const element = await mountToolbar({ selected: true });
      expect(
        screen.getByText(/Drag a point, or use the arrow keys/),
      ).toBeTruthy();

      element.drawing = true;
      await settled(element);
      expect(
        screen.queryByText(/Drag a point, or use the arrow keys/),
      ).toBeNull();
      expect(screen.getByText(/add corners/)).toBeTruthy();
    });

    it.each([
      ["path", "Next point"],
      ["circle", "Larger radius"],
    ] as const)(
      "gives way to the controls of a selected %s, which already say what to do, to keep the toolbar short",
      async (groupKind, control) => {
        await mountToolbar({ selected: true, groupKind });

        expect(screen.getByTestId("draw-selected-group")).toBeTruthy();
        expect(button(control)).toBeTruthy();
        expect(
          screen.queryByText(/Drag a point, or use the arrow keys/),
        ).toBeNull();
        expect(screen.queryByText(/add corners/)).toBeNull();
      },
    );
  });

  describe("keys", () => {
    const press = (target: Element, init: KeyboardEventInit): KeyboardEvent => {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(event);
      return event;
    };

    it("hands Control and Z, Command and Z and Escape from anywhere in the toolbar to the command, and stops the key when it was one", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => true);
      await mountToolbar({}, { keyCommand });

      const undo = press(button("Add point at map center"), {
        key: "z",
        ctrlKey: true,
      });
      const redo = press(radio("Line"), { key: "z", metaKey: true });
      const stepBack = press(button("Shapes and export"), { key: "Escape" });

      expect(keyCommand).toHaveBeenCalledTimes(3);
      expect(keyCommand.mock.calls.map(([event]) => event.key)).toEqual([
        "z",
        "z",
        "Escape",
      ]);
      expect(undo.defaultPrevented).toBe(true);
      expect(redo.defaultPrevented).toBe(true);
      expect(stepBack.defaultPrevented).toBe(true);
    });

    it("leaves a key alone that the command did not take", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => false);
      await mountToolbar({}, { keyCommand });

      const event = press(button("Undo"), { key: "Escape" });

      expect(keyCommand).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(false);
    });

    it("hands no other key from outside the group to the command", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => true);
      await mountToolbar(
        { groupKind: "path", groupLabel: "3 points" },
        { keyCommand },
      );

      for (const key of ["ArrowRight", "Delete", "Backspace", "[", "]", "a"]) {
        // The switch stops an arrow itself, so it never reaches the toolbar's handler.
        press(radio("Area"), { key });
      }
      press(button("Add point at map center"), { key: "ArrowLeft" });

      expect(keyCommand).not.toHaveBeenCalled();
    });

    it("hands the arrow, delete and bracket keys to the command from inside the selected shape's group, and nothing else", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => true);
      await mountToolbar(
        { groupKind: "path", groupLabel: "3 points" },
        { keyCommand },
      );

      const keys = [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Delete",
        "Backspace",
        "[",
        "]",
      ];
      for (const key of keys) {
        expect(press(button("Next point"), { key }).defaultPrevented).toBe(
          true,
        );
      }
      expect(keyCommand.mock.calls.map(([event]) => event.key)).toEqual(keys);
      keyCommand.mockClear();
      expect(press(button("Next point"), { key: "a" }).defaultPrevented).toBe(
        false,
      );
      expect(keyCommand).not.toHaveBeenCalled();
    });

    it("ignores a key an earlier handler already took", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => true);
      await mountToolbar({}, { keyCommand });
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      event.preventDefault();

      toolbar().dispatchEvent(event);

      expect(keyCommand).not.toHaveBeenCalled();
    });

    it("hears a key from the toolbar itself, not only from its buttons", async () => {
      const keyCommand = vi.fn((_event: DrawKeyEvent) => true);
      await mountToolbar({}, { keyCommand });

      expect(press(toolbar(), { key: "Escape" }).defaultPrevented).toBe(true);
      expect(keyCommand).toHaveBeenCalledTimes(1);
    });
  });

  describe("focus", () => {
    const outsiders: HTMLElement[] = [];
    const outsider = () => {
      const other = document.createElement("button");
      document.body.append(other);
      outsiders.push(other);
      return other;
    };
    /** Lets every pending microtask run, so a focus move that was going to happen has. */
    const later = () => new Promise((done) => setTimeout(done, 0));
    afterEach(() => {
      for (const other of outsiders.splice(0)) {
        other.remove();
      }
    });

    it("moves focus to the chosen shape type once it has drawn", async () => {
      const element = await mountToolbar({ mode: "line" });

      expect(document.activeElement).toBe(radio("Line"));
      expect(element.contains(document.activeElement)).toBe(true);
    });

    it("moves focus to its first button when there is no switch to choose from", async () => {
      await mountToolbar({ content: { ...content, modes: [] } });

      expect(document.activeElement).toBe(toolbar().querySelector("button"));
    });

    it("leaves it where it went between joining the page and drawing", async () => {
      const element = create();
      document.body.append(element);
      const moved = outsider();
      moved.focus();

      await settled(element);
      await later();

      expect(document.activeElement).toBe(moved);
      element.remove();
    });

    it("leaves it on what a parent focused after the element joined, even before its first draw", async () => {
      const opener = outsider();
      const element = create();
      document.body.append(element);
      opener.focus();
      element.flush();

      await settled(element);
      await later();

      expect(document.activeElement).toBe(opener);
      element.remove();
    });

    it("leaves it on a button inside that a parent focused as it came back from the sheet", async () => {
      const element = create();
      document.body.append(element);
      element.flush();
      element.shapesButton?.focus();

      await settled(element);
      await later();

      expect(document.activeElement).toBe(element.shapesButton);
      element.remove();
    });

    it("takes it when it was already somewhere else and nothing has moved it since", async () => {
      outsider().focus();
      const element = create();
      document.body.append(element);

      await settled(element);

      try {
        await vi.waitFor(() =>
          expect(document.activeElement).toBe(radio("Area")),
        );
      } finally {
        element.remove();
      }
    });

    it("does not take focus again when a property changes", async () => {
      const element = await mountToolbar();
      button("Done").focus();

      element.status = "Polygon 1, 1 point";
      element.drawing = true;
      await settled(element);

      expect(document.activeElement).toBe(button("Finish"));
    });
  });

  describe("scrolling", () => {
    const scroller = () => screen.getByTestId("draw-toolbar-scroll");

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("says what is left to scroll to on its scroller after each draw", async () => {
      const element = await mountToolbar();
      expect(scroller().dataset.scrollMore).toBe("none");

      sizeOf(scroller(), {
        scrollTop: 0,
        clientHeight: 100,
        scrollHeight: 300,
      });
      element.status = "Polygon 1, 1 point";
      await settled(element);

      expect(scroller().dataset.scrollMore).toBe("below");
    });

    it("follows a scroll and a resize, and stops following once it has left the page", async () => {
      let resize: () => void = () => undefined;
      const disconnect = vi.fn();
      class FakeResizeObserver {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      }
      vi.stubGlobal("ResizeObserver", FakeResizeObserver);
      const element = await mountToolbar();

      sizeOf(scroller(), {
        scrollTop: 200,
        clientHeight: 100,
        scrollHeight: 300,
      });
      scroller().dispatchEvent(new Event("scroll"));
      expect(scroller().dataset.scrollMore).toBe("above");
      sizeOf(scroller(), {
        scrollTop: 0,
        clientHeight: 300,
        scrollHeight: 300,
      });
      resize();
      expect(scroller().dataset.scrollMore).toBe("none");

      const node = scroller();
      element.remove();
      expect(disconnect).toHaveBeenCalledTimes(1);
      sizeOf(node, { scrollTop: 200, clientHeight: 100, scrollHeight: 300 });
      node.dispatchEvent(new Event("scroll"));
      expect(node.dataset.scrollMore).toBe("none");
    });

    it("follows the scroll again after it has been put back on the page", async () => {
      const element = await mountToolbar();
      const node = scroller();
      element.remove();

      document.body.append(element);
      await element.updateComplete;

      sizeOf(node, { scrollTop: 50, clientHeight: 100, scrollHeight: 300 });
      node.dispatchEvent(new Event("scroll"));
      expect(node.dataset.scrollMore).toBe("both");
    });

    it("watches the scroller once, however often it draws", async () => {
      const observe = vi.fn();
      class FakeResizeObserver {
        observe = observe;
        disconnect = vi.fn();
      }
      vi.stubGlobal("ResizeObserver", FakeResizeObserver);
      const element = await mountToolbar();
      const first = observe.mock.calls.length;

      element.status = "Polygon 1, 1 point";
      await settled(element);
      element.drawing = true;
      await settled(element);

      expect(observe.mock.calls.length).toBe(first);
    });
  });

  it("draws every word of new content", async () => {
    const element = await mountToolbar({
      groupKind: "path",
      groupLabel: "3 punte",
    });
    const afrikaans = drawToolbarContent(
      new FakeMessageCatalog({
        language: "af",
        overrides: {
          "tools.draw.undo": "Ontdoen",
          "tools.draw.mode.circle": "Sirkel",
          "tools.draw.nextPoint": "Volgende punt",
          "tools.draw.finish": "Voltooi",
        },
      }),
      "Teken",
    );

    element.content = afrikaans;
    await settled(element);

    expect(screen.getByRole("region", { name: "Teken" })).toBeTruthy();
    expect(button("Ontdoen")).toBeTruthy();
    expect(button("Volgende punt")).toBeTruthy();
    expect(radio("Sirkel")).toBeTruthy();
    expect(
      screen
        .getByTestId("draw-done")
        .querySelector(`.${primaryLabel}`)
        ?.getAttribute("data-reserve"),
    ).toBe("Voltooi");
  });
});
