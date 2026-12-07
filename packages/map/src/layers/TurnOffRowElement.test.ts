// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import * as styles from "./Layers.css";
import type { TurnOffRowElement } from "./TurnOffRowElement";
import type { TurnOffRowView } from "./turnOffView";

const tags = definePrivateElements();

const ALL: TurnOffRowView = {
  rowClass: styles.turnOffRow,
  button: {
    variant: "secondary",
    label: "Turn off all layers",
    detail: "3 on",
    className: null,
    disabled: false,
  },
  undo: null,
};

const UNDO = {
  text: "Turned off 3 layers.",
  label: "Undo turning off 3 layers",
  word: "Undo",
};

const WITH_UNDO: TurnOffRowView = { ...ALL, undo: UNDO };

const GROUP_ONLY_UNDO: TurnOffRowView = {
  rowClass: styles.groupActions,
  button: null,
  undo: UNDO,
};

const GROUP: TurnOffRowView = {
  rowClass: styles.groupActions,
  button: {
    variant: "quiet",
    label: "Turn off 2 in Samples",
    detail: null,
    className: styles.groupTurnOff,
    disabled: false,
  },
  undo: null,
};

function callbacks() {
  return {
    press: vi.fn(),
    undo: vi.fn(),
    hold: vi.fn(),
    release: vi.fn(),
  };
}

async function mountRow(view: TurnOffRowView | null = ALL) {
  const element = document.createElement(tags.turnOffRow) as TurnOffRowElement;
  const calls = callbacks();
  element.view = view;
  element.press = calls.press;
  element.undo = calls.undo;
  element.hold = calls.hold;
  element.release = calls.release;
  await mountElement(element);
  return { element, calls };
}

async function show(element: TurnOffRowElement, view: TurnOffRowView | null) {
  element.view = view;
  await element.updateComplete;
}

const status = () => screen.getByText(/^Turned off/);
const undoButton = () => screen.getByRole("button", { name: /^Undo/ });
const mainButton = () => screen.getByRole("button", { name: /^Turn off/ });

afterEach(() => {
  vi.restoreAllMocks();
  unmountElements();
});

describe("the private turn-off row element", () => {
  it("is drawn in the light DOM with no style and nothing when it has no view", async () => {
    const { element } = await mountRow(null);

    expect(element.shadowRoot).toBeNull();
    expect(element.querySelector("*")).toBeNull();
    await show(element, ALL);
    expect(element.firstElementChild?.className).toBe(styles.turnOffRow);
    expect(element.querySelector("[style]")).toBeNull();
  });

  it("is a row of the class its view gives, which says how it sits in the section", async () => {
    const { element } = await mountRow(ALL);
    expect(element.firstElementChild?.className).toBe(styles.turnOffRow);

    await show(element, GROUP);

    expect(element.firstElementChild?.className).toBe(styles.groupActions);
  });

  it("draws the button the view describes, with its count in a span of its own class directly after the label", async () => {
    await mountRow();

    const button = mainButton();
    expect(button).toHaveTextContent("Turn off all layers3 on");
    expect(button.querySelector(`.${styles.turnOffCount}`)?.textContent).toBe(
      "3 on",
    );
    expect(button.className).toContain("secondary");
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("draws no count span for a button that has no detail, and adds the view's class", async () => {
    await mountRow(GROUP);

    const button = mainButton();
    expect(button.querySelector(`.${styles.turnOffCount}`)).toBeNull();
    expect(button.className).toContain(styles.groupTurnOff);
    expect(button).toHaveTextContent(/^Turn off 2 in Samples$/);
  });

  it("calls press for each click on the button", async () => {
    const { calls } = await mountRow();

    mainButton().click();
    mainButton().click();

    expect(calls.press).toHaveBeenCalledTimes(2);
    expect(calls.undo).not.toHaveBeenCalled();
  });

  it("does not call press while the button is disabled, and says so with aria-disabled", async () => {
    const { calls } = await mountRow({
      ...ALL,
      button: {
        ...(ALL.button as NonNullable<TurnOffRowView["button"]>),
        disabled: true,
      },
    });

    mainButton().click();

    expect(calls.press).not.toHaveBeenCalled();
    expect(mainButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps a disabled button focusable and reads its reason with it", async () => {
    await mountRow({
      ...ALL,
      button: {
        ...(ALL.button as NonNullable<TurnOffRowView["button"]>),
        disabled: true,
        reason: "None on.",
      },
    });

    mainButton().focus();

    expect(document.activeElement).toBe(mainButton());
    const reasonId = mainButton().getAttribute("aria-describedby");
    expect(reasonId).not.toBeNull();
    expect(document.getElementById(reasonId as string)?.textContent).toBe(
      "None on.",
    );
  });

  it("draws no reason for a button that can run", async () => {
    await mountRow(ALL);

    expect(mainButton().hasAttribute("aria-describedby")).toBe(false);
  });

  it("draws no button when the view has none", async () => {
    await mountRow(GROUP_ONLY_UNDO);

    expect(screen.queryByRole("button", { name: /^Turn off/ })).toBeNull();
    expect(undoButton()).toBeInTheDocument();
  });

  describe("the status and Undo", () => {
    it("draws the text and Undo as one status, with nothing between them, and no live region", async () => {
      const { element } = await mountRow(WITH_UNDO);

      const box = undoButton().parentElement as HTMLElement;
      expect(box.className).toBe(styles.undoStatus);
      expect(box.textContent).toBe("Turned off 3 layers.Undo");
      expect(box.parentElement).toBe(element.firstElementChild);
      expect(status()).toBe(box);
      expect(element.querySelector("[aria-live], [role=status]")).toBeNull();
    });

    it("names Undo for what it undoes, beginning with its visible word", async () => {
      await mountRow(WITH_UNDO);

      expect(undoButton()).toHaveAccessibleName("Undo turning off 3 layers");
      expect(undoButton()).toHaveTextContent(/^Undo$/);
    });

    it("draws the status after the button, so Undo is the next stop", async () => {
      await mountRow(WITH_UNDO);

      expect(
        mainButton().compareDocumentPosition(undoButton()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("calls undo for a click on Undo, and not press", async () => {
      const { calls } = await mountRow(WITH_UNDO);

      undoButton().click();

      expect(calls.undo).toHaveBeenCalledOnce();
      expect(calls.press).not.toHaveBeenCalled();
    });

    it("draws neither before the action has run, and takes them away when it ends", async () => {
      const { element } = await mountRow(ALL);
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();

      await show(element, WITH_UNDO);
      expect(undoButton()).toBeInTheDocument();

      await show(element, ALL);
      expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
      expect(screen.queryByText(/^Turned off/)).toBeNull();
    });
  });

  describe("holding the countdown", () => {
    it("holds for a mouse over the status and releases when it leaves", async () => {
      const { calls } = await mountRow(WITH_UNDO);

      status().dispatchEvent(
        new PointerEvent("pointerenter", { pointerType: "mouse" }),
      );
      expect(calls.hold).toHaveBeenCalledExactlyOnceWith("pointer");

      status().dispatchEvent(
        new PointerEvent("pointerleave", { pointerType: "mouse" }),
      );
      expect(calls.release).toHaveBeenCalledExactlyOnceWith("pointer");
    });

    it("is not held, or released, by a tap", async () => {
      const { calls } = await mountRow(WITH_UNDO);

      status().dispatchEvent(
        new PointerEvent("pointerenter", { pointerType: "touch" }),
      );
      status().dispatchEvent(
        new PointerEvent("pointerleave", { pointerType: "touch" }),
      );

      expect(calls.hold).not.toHaveBeenCalled();
      expect(calls.release).not.toHaveBeenCalled();
    });

    it("holds for keyboard focus inside the status and releases when it leaves", async () => {
      const { calls } = await mountRow(WITH_UNDO);

      undoButton().focus();
      expect(calls.hold).toHaveBeenCalledExactlyOnceWith("focus");

      undoButton().blur();
      expect(calls.release).toHaveBeenCalledExactlyOnceWith("focus");
    });

    it("does not hold for focus without a focus ring, which a click handed to Undo", async () => {
      const { calls } = await mountRow(WITH_UNDO);
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, "matches").mockImplementation(function (
        this: Element,
        selector: string,
      ) {
        return selector === ":focus-visible"
          ? false
          : matches.call(this, selector);
      });

      undoButton().focus();

      expect(calls.hold).not.toHaveBeenCalled();
    });

    it("does not hold for focus on the button before it, which is not in the status", async () => {
      const { calls } = await mountRow(WITH_UNDO);

      mainButton().focus();

      expect(calls.hold).not.toHaveBeenCalled();
    });

    it("lets go of both when the status goes because the offer ended", async () => {
      const { element, calls } = await mountRow(WITH_UNDO);

      await show(element, ALL);

      expect(calls.release.mock.calls).toEqual([["pointer"], ["focus"]]);
    });

    it("lets go of both when the element leaves the page with the status showing, as when the section closes while the pointer is on it", async () => {
      const { element, calls } = await mountRow(WITH_UNDO);

      element.remove();

      expect(calls.release.mock.calls).toEqual([["pointer"], ["focus"]]);
    });

    it("lets go of nothing when it leaves the page with no status showing", async () => {
      const { element, calls } = await mountRow(ALL);

      element.remove();

      expect(calls.release).not.toHaveBeenCalled();
    });

    it("lets go of nothing when the view changes but the status stays", async () => {
      const { element, calls } = await mountRow(WITH_UNDO);

      await show(element, {
        ...WITH_UNDO,
        undo: { ...UNDO, text: "Turned off 2 layers." },
      });

      expect(calls.release).not.toHaveBeenCalled();
    });
  });

  describe("keeping focus on the page", () => {
    it("hands focus to Undo when the group's button that had it goes and Undo comes", async () => {
      const { element } = await mountRow(GROUP);
      mainButton().focus();

      await show(element, GROUP_ONLY_UNDO);

      expect(undoButton()).toHaveFocus();
    });

    it("hands focus on when the browser blurs the button as the draw takes it off the page, while it is still on it", async () => {
      const { element } = await mountRow(GROUP);
      mainButton().focus();
      const remove = Element.prototype.remove;
      vi.spyOn(Element.prototype, "remove").mockImplementation(function (
        this: Element,
      ) {
        if (this.localName === "button") {
          this.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        }
        remove.call(this);
      });

      await show(element, GROUP_ONLY_UNDO);

      expect(undoButton()).toHaveFocus();
    });

    it("hands focus back to the button when Undo that had it goes and the button returns", async () => {
      const { element } = await mountRow(GROUP_ONLY_UNDO);
      undoButton().focus();

      await show(element, GROUP);

      expect(mainButton()).toHaveFocus();
    });

    it("hands focus to the button when the status that had it goes and the button stays", async () => {
      const { element } = await mountRow(WITH_UNDO);
      undoButton().focus();

      await show(element, ALL);

      expect(mainButton()).toHaveFocus();
    });

    it("leaves focus alone when the person had moved on to another control", async () => {
      const { element } = await mountRow(GROUP);
      const elsewhere = document.createElement("button");
      document.body.append(elsewhere);
      mainButton().focus();
      elsewhere.focus();

      await show(element, GROUP_ONLY_UNDO);

      expect(elsewhere).toHaveFocus();
      elsewhere.remove();
    });

    it("leaves focus alone when the person took it off the button and left it nowhere", async () => {
      const { element } = await mountRow(GROUP);
      mainButton().focus();
      mainButton().blur();

      await show(element, GROUP_ONLY_UNDO);

      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus alone when nothing in the row had it", async () => {
      const { element } = await mountRow(GROUP);

      await show(element, GROUP_ONLY_UNDO);

      expect(document.activeElement).toBe(document.body);
    });

    it("hands on only once for what had focus", async () => {
      const { element } = await mountRow(GROUP);
      mainButton().focus();
      await show(element, GROUP_ONLY_UNDO);
      undoButton().blur();

      await show(element, GROUP);

      expect(document.activeElement).toBe(document.body);
    });

    it("keeps focus on the button that stays when Undo appears", async () => {
      const { element } = await mountRow(ALL);
      mainButton().focus();

      await show(element, WITH_UNDO);

      expect(mainButton()).toHaveFocus();
    });

    it("does nothing for a view that changes while the status stays shown", async () => {
      const { element } = await mountRow(WITH_UNDO);
      undoButton().focus();
      undoButton().blur();

      await show(element, {
        ...WITH_UNDO,
        undo: { ...UNDO, text: "Turned off 1." },
      });

      expect(document.activeElement).toBe(document.body);
    });
  });

  it("is defined once however often it is asked", () => {
    expect(definePrivateElements().turnOffRow).toBe(tags.turnOffRow);
  });
});
