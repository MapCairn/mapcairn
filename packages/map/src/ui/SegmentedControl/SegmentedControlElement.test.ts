// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type {
  SegmentedControlElement,
  SegmentedItem,
} from "./SegmentedControlElement";

const tags = definePrivateElements();

const OPTIONS: readonly SegmentedItem[] = [
  { value: "walk", label: "Walk" },
  { value: "cycle", label: "Cycle" },
  { value: "drive", label: "Drive" },
];

interface Setup {
  readonly value?: string;
  readonly disabled?: boolean;
  readonly options?: readonly SegmentedItem[];
  readonly itemTestId?: string;
  readonly direction?: "ltr" | "rtl";
}

/** Mounts a control named "Travel", with a button after it to take focus away. */
async function mountControl({
  value = "cycle",
  disabled = false,
  options = OPTIONS,
  itemTestId,
  direction = "ltr",
}: Setup = {}) {
  const element = document.createElement(
    tags.segmented,
  ) as SegmentedControlElement;
  element.label = "Travel";
  element.options = options;
  element.value = value;
  element.disabled = disabled;
  element.itemTestId = itemTestId;
  element.direction = direction;
  const choose = vi.fn();
  element.choose = choose;
  await mountElement(element);
  const after = document.createElement("button");
  after.textContent = "After";
  document.body.append(after);
  return { element, choose, after };
}

const radio = (name: string) => screen.getByRole("radio", { name });
const group = () => screen.getByRole("radiogroup", { name: "Travel" });
/** Waits for the element's own render, which a change of its tab stop schedules. */
const rendered = () => (group() as SegmentedControlElement).updateComplete;

/** Presses a key and lets a deferred focus move happen. Returns whether the default stayed. */
function press(
  target: Element,
  key: string,
  modifiers: KeyboardEventInit = {},
): boolean {
  const kept = fireEvent.keyDown(target, {
    key,
    cancelable: true,
    ...modifiers,
  });
  vi.advanceTimersByTime(0);
  return kept;
}

afterEach(() => {
  unmountElements();
  document.body.replaceChildren();
});

describe("the private segmented control element", () => {
  it("is a radio group named by its label", async () => {
    const { element } = await mountControl();

    expect(group()).toBe(element);
    expect(within(group()).getAllByRole("radio")).toHaveLength(3);
  });

  it("checks exactly the item that matches the value", async () => {
    await mountControl({ value: "drive" });

    expect(
      screen
        .getAllByRole("radio")
        .map((item) => item.getAttribute("aria-checked")),
    ).toEqual(["false", "false", "true"]);
  });

  it("reports an item that is clicked, which is how Space and Enter arrive on a button", async () => {
    const { choose } = await mountControl();

    radio("Drive").click();

    expect(choose).toHaveBeenCalledExactlyOnceWith("drive");
  });

  it("does not clear the selection when the chosen item is clicked again", async () => {
    const { choose } = await mountControl();

    radio("Cycle").click();

    expect(choose).not.toHaveBeenCalled();
    expect(radio("Cycle")).toBeChecked();
  });

  it("never changes its own value: the check mark follows what its parent sets", async () => {
    const { element } = await mountControl();
    const marked = () =>
      screen
        .getAllByRole("radio")
        .map((item) => item.querySelector("svg") !== null);
    expect(marked()).toEqual([false, true, false]);

    radio("Drive").click();
    await element.updateComplete;
    expect(marked()).toEqual([false, true, false]);

    element.value = "drive";
    await element.updateComplete;
    expect(marked()).toEqual([false, false, true]);
  });

  it("keeps the check mark out of the accessible name", async () => {
    await mountControl();

    expect(
      radio("Cycle").querySelector("svg")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("places an item's icon node before its label, and leaves the name alone", async () => {
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "*";

    await mountControl({
      options: [
        { value: "walk", label: "Walk", icon },
        { value: "cycle", label: "Cycle" },
      ],
    });

    expect(radio("Walk").firstElementChild).toBe(icon);
    expect(radio("Walk")).toHaveAccessibleName("Walk");
  });

  it("marks an item with its own language, and leaves the rest unmarked", async () => {
    await mountControl({
      options: [
        { value: "auto", label: "Automatic" },
        { value: "af", label: "Afrikaans", lang: "af" },
      ],
    });

    expect(radio("Afrikaans").lang).toBe("af");
    expect(radio("Automatic").hasAttribute("lang")).toBe(false);
  });

  it("derives a test id for each item, and adds none without one", async () => {
    const { element } = await mountControl({ itemTestId: "travel" });
    expect(screen.getByTestId("travel-drive")).toBe(radio("Drive"));

    element.itemTestId = undefined;
    await element.updateComplete;
    expect(radio("Drive").hasAttribute("data-testid")).toBe(false);
  });

  it("does not choose from a disabled control", async () => {
    const { choose } = await mountControl({ disabled: true });

    radio("Drive").click();

    expect(choose).not.toHaveBeenCalled();
    expect(radio("Drive")).toBeDisabled();
  });

  it("carries the direction it is given", async () => {
    await mountControl({ direction: "rtl" });

    expect(group()).toHaveAttribute("dir", "rtl");
  });
});

describe("the segmented control's keyboard model", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["ArrowRight", "Drive"],
    ["ArrowDown", "Drive"],
    ["ArrowLeft", "Walk"],
    ["ArrowUp", "Walk"],
    ["Home", "Walk"],
    ["PageUp", "Walk"],
    ["End", "Drive"],
    ["PageDown", "Drive"],
  ])(
    "moves focus on %s without choosing, and keeps the page still",
    async (key, to) => {
      const { choose } = await mountControl();
      radio("Cycle").focus();

      expect(press(radio("Cycle"), key)).toBe(false);

      expect(document.activeElement).toBe(radio(to));
      expect(choose).not.toHaveBeenCalled();
      expect(radio("Cycle")).toBeChecked();
    },
  );

  it("swaps Left and Right on a right-to-left page", async () => {
    await mountControl({ direction: "rtl" });
    radio("Cycle").focus();

    press(radio("Cycle"), "ArrowRight");

    expect(document.activeElement).toBe(radio("Walk"));
  });

  it("wraps from one end to the other", async () => {
    await mountControl();
    radio("Drive").focus();

    press(radio("Drive"), "ArrowRight");
    expect(document.activeElement).toBe(radio("Walk"));
    press(radio("Walk"), "ArrowLeft");
    expect(document.activeElement).toBe(radio("Drive"));
  });

  it.each([["altKey"], ["ctrlKey"], ["metaKey"], ["shiftKey"]])(
    "leaves an arrow held with %s to the browser",
    async (modifier) => {
      await mountControl();
      radio("Cycle").focus();

      expect(press(radio("Cycle"), "ArrowRight", { [modifier]: true })).toBe(
        true,
      );

      expect(document.activeElement).toBe(radio("Cycle"));
    },
  );

  it("leaves other keys to the browser", async () => {
    await mountControl();
    radio("Cycle").focus();

    for (const key of ["a", " ", "Enter", "Tab"]) {
      expect(press(radio("Cycle"), key)).toBe(true);
    }
  });

  it("is one tab stop, and gives the stop among its items to the one with focus", async () => {
    const { after } = await mountControl();
    const stops = () =>
      screen.getAllByRole("radio").map((item) => item.getAttribute("tabindex"));
    expect(stops()).toEqual(["-1", "-1", "-1"]);

    radio("Walk").focus();
    await rendered();

    expect(stops()).toEqual(["0", "-1", "-1"]);
    after.focus();
    await rendered();
    expect(stops()).toEqual(["0", "-1", "-1"]);
    expect(group().getAttribute("tabindex")).toBe("0");
  });

  it("gives the tab stop to an item on mouse down, which Safari does not focus", async () => {
    await mountControl();

    fireEvent.mouseDown(radio("Drive"));
    await rendered();

    expect(radio("Drive").getAttribute("tabindex")).toBe("0");
  });

  it("goes in on the chosen item, not the one that had focus last", async () => {
    const { after } = await mountControl();
    radio("Walk").focus();
    after.focus();

    group().focus();

    expect(document.activeElement).toBe(radio("Cycle"));
  });

  it("goes in on the first item when nothing matches the value", async () => {
    await mountControl({ value: "fly" });

    group().focus();

    expect(document.activeElement).toBe(radio("Walk"));
  });

  it("does not move focus when a pointer focuses the group itself", async () => {
    await mountControl();

    fireEvent.mouseDown(group());
    group().focus();

    expect(document.activeElement).toBe(group());
  });

  it("takes the group out of the tab order while Shift+Tab leaves it, and puts it back", async () => {
    const { after } = await mountControl();
    radio("Cycle").focus();

    expect(press(radio("Cycle"), "Tab", { shiftKey: true })).toBe(true);

    expect(group().getAttribute("tabindex")).toBe("-1");
    after.focus();
    expect(group().getAttribute("tabindex")).toBe("0");
  });

  it("marks the chosen item on and the rest off, for styles and focus", async () => {
    await mountControl();

    expect(
      screen.getAllByRole("radio").map((item) => item.dataset.state),
    ).toEqual(["off", "on", "off"]);
  });

  it("makes every item a button that submits no form", async () => {
    await mountControl();

    for (const item of screen.getAllByRole("radio")) {
      expect(item.tagName).toBe("BUTTON");
      expect(item.getAttribute("type")).toBe("button");
      expect(item.hasAttribute("aria-pressed")).toBe(false);
    }
  });

  it("is out of the tab order when disabled", async () => {
    await mountControl({ disabled: true });

    expect(group().getAttribute("tabindex")).toBe("-1");
    for (const item of screen.getAllByRole("radio")) {
      expect(item).toBeDisabled();
      expect(item.hasAttribute("data-disabled")).toBe(true);
    }
  });

  it("keeps focus on an item while the choice changes around it", async () => {
    const { element } = await mountControl();
    radio("Drive").focus();

    element.value = "drive";
    await element.updateComplete;

    expect(document.activeElement).toBe(radio("Drive"));
    expect(radio("Drive")).toBeChecked();
  });
});
