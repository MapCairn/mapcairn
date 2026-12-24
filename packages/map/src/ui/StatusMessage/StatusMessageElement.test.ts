// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { type HeldFrames, holdFrames } from "../../frameTestHarness";
import { definePrivateElements } from "../../lit/elements";
import type { StatusMessageElement } from "./StatusMessageElement";

const tags = definePrivateElements();

interface MessageProperties {
  readonly variant?: "info" | "success" | "error";
  readonly text?: string;
  readonly actionLabel?: string;
  readonly dismissLabel?: string;
  readonly autoDismissMs?: number;
  readonly testId?: string;
  readonly boxClass?: string;
  readonly onDismiss?: () => void;
  readonly onAction?: () => void;
  readonly focusFallback?: () => void;
}

function createMessage(
  properties: MessageProperties = {},
): StatusMessageElement {
  const element = document.createElement(tags.status) as StatusMessageElement;
  element.variant = properties.variant ?? "info";
  element.text = properties.text ?? "Hello";
  element.actionLabel = properties.actionLabel;
  element.dismissLabel = properties.dismissLabel ?? "Dismiss";
  if (properties.autoDismissMs !== undefined) {
    element.autoDismissMs = properties.autoDismissMs;
  }
  element.testId = properties.testId;
  element.boxClass = properties.boxClass;
  element.onDismiss = properties.onDismiss;
  element.onAction = properties.onAction;
  element.focusFallback = properties.focusFallback;
  return element;
}

let frames: HeldFrames;

/** Mounts a message and lets the two frames pass that fill its live region. */
async function mountMessage(
  properties: MessageProperties = {},
): Promise<StatusMessageElement> {
  const element = await mountElement(createMessage(properties));
  frames.step();
  frames.step();
  await element.updateComplete;
  return element;
}

const button = (name: string) => screen.getByRole("button", { name });

/** Lets the timer count down without the page's other timers. */
const advance = (ms: number) => vi.advanceTimersByTime(ms);

describe("the private status message element", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "Date", "performance"],
    });
    frames = holdFrames();
  });

  afterEach(() => {
    unmountElements();
    document.body.replaceChildren();
    frames.restore();
    vi.useRealTimers();
  });

  describe("what it says", () => {
    it("is a polite status for info and success", async () => {
      const element = await mountMessage({ text: "Link copied" });
      expect(screen.getByRole("status").textContent).toBe("Link copied");
      expect(screen.queryByRole("alert")).toBeNull();

      element.variant = "success";
      element.text = "Saved";
      await element.updateComplete;
      expect(screen.getByRole("status").textContent).toBe("Saved");
    });

    it("is an alert for errors", async () => {
      await mountMessage({ variant: "error", text: "Tiles failed to load" });
      expect(screen.getByRole("alert").textContent).toBe(
        "Tiles failed to load",
      );
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("draws its live region empty and fills it two frames after it has joined the page", async () => {
      const element = createMessage({ text: "Failed" });
      document.body.append(element);
      element.flush();
      expect(screen.getByRole("status").textContent).toBe("");
      frames.step();
      await element.updateComplete;
      expect(screen.getByRole("status").textContent).toBe("");
      frames.step();
      await element.updateComplete;
      expect(screen.getByRole("status").textContent).toBe("Failed");
    });

    it("does not count down or run out while its frames are held, as in a hidden tab, and starts once it holds its text", async () => {
      const onDismiss = vi.fn();
      const element = createMessage({ text: "Failed", onDismiss });
      document.body.append(element);
      element.flush();
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      expect(screen.getByRole("status").textContent).toBe("");
      frames.step();
      frames.step();
      await element.updateComplete;
      expect(screen.getByRole("status").textContent).toBe("Failed");
      advance(5999);
      expect(onDismiss).not.toHaveBeenCalled();
      advance(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("holds no frame and fills nothing once it has left the page before the fill", async () => {
      const element = createMessage({ text: "Failed" });
      document.body.append(element);
      element.flush();
      const status = screen.getByRole("status");
      frames.step();
      element.remove();
      expect(frames.pending()).toBe(0);
      frames.step();
      await element.updateComplete;
      expect(status.textContent).toBe("");
    });

    it("fills when it comes back to the page before it was filled, and only once", async () => {
      const element = createMessage({ text: "Failed" });
      document.body.append(element);
      element.flush();
      element.remove();
      document.body.append(element);
      expect(frames.pending()).toBe(1);
      frames.step();
      frames.step();
      await element.updateComplete;
      expect(screen.getByRole("status").textContent).toBe("Failed");
      element.remove();
      document.body.append(element);
      expect(frames.pending()).toBe(0);
    });

    it("keeps the action and dismiss buttons out of the live region", async () => {
      await mountMessage({
        variant: "error",
        actionLabel: "Retry",
        text: "Failed",
      });
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe("Failed");
      expect(alert.querySelector("button")).toBeNull();
    });

    it("draws an icon beside the text, and one in the dismiss button, both hidden from assistive technology", async () => {
      await mountMessage({ variant: "error", testId: "msg" });
      expect(
        screen.getByTestId("msg").querySelectorAll("svg[aria-hidden='true']")
          .length,
      ).toBe(2);
    });

    it("puts its marker, test id and extra class on the box it draws, not on its own host", async () => {
      const element = await mountMessage({ testId: "msg", boxClass: "extra" });
      const box = screen.getByTestId("msg");
      expect(box.parentElement).toBe(element);
      expect(box.hasAttribute("data-status-message")).toBe(true);
      expect(box.classList.contains("extra")).toBe(true);
      expect(element.hasAttribute("data-status-message")).toBe(false);
      expect(element.hasAttribute("data-testid")).toBe(false);
    });

    it("names the dismiss button by the label it is given", async () => {
      await mountMessage({ dismissLabel: "Maak toe" });
      expect(button("Maak toe")).toBeTruthy();
    });
  });

  describe("what a person can do", () => {
    it("calls onDismiss from the dismiss button", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ onDismiss });
      fireEvent.click(button("Dismiss"));
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("runs an action without dismissing", async () => {
      const onDismiss = vi.fn();
      const onAction = vi.fn();
      await mountMessage({ actionLabel: "Retry", onAction, onDismiss });
      fireEvent.click(button("Retry"));
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it("draws no action button without a label for one", async () => {
      await mountMessage();
      expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("calls the latest callbacks, not the ones it was first given", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const element = await mountMessage({ onDismiss: first });
      element.onDismiss = second;
      fireEvent.click(button("Dismiss"));
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  describe("dismissing itself", () => {
    it("never dismisses an error", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ variant: "error", onDismiss });
      advance(10 * 60 * 1000);
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it("dismisses info and success after 6 seconds by default", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ variant: "success", onDismiss });
      advance(5999);
      expect(onDismiss).not.toHaveBeenCalled();
      advance(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("never dismisses sooner than 6 seconds, but allows longer", async () => {
      const quick = vi.fn();
      const slow = vi.fn();
      await mountMessage({ autoDismissMs: 1000, onDismiss: quick });
      await mountMessage({ autoDismissMs: 10000, onDismiss: slow });
      advance(5999);
      expect(quick).not.toHaveBeenCalled();
      advance(1);
      expect(quick).toHaveBeenCalledTimes(1);
      advance(3999);
      expect(slow).not.toHaveBeenCalled();
      advance(1);
      expect(slow).toHaveBeenCalledTimes(1);
    });

    it("says it once, and does not count down again if it is still on the page", async () => {
      const onDismiss = vi.fn();
      const element = await mountMessage({ onDismiss });
      advance(6000);
      element.text = "Still here";
      element.variant = "success";
      await element.updateComplete;
      fireEvent.mouseEnter(screen.getByRole("status").parentElement as Element);
      fireEvent.mouseLeave(screen.getByRole("status").parentElement as Element);
      advance(60000);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("pauses while hovered and resumes with the time left", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ onDismiss, testId: "msg" });
      const message = screen.getByTestId("msg");
      advance(4000);
      fireEvent.mouseEnter(message);
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      fireEvent.mouseLeave(message);
      advance(1999);
      expect(onDismiss).not.toHaveBeenCalled();
      advance(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("pauses while it holds focus and resumes when focus leaves", async () => {
      const onDismiss = vi.fn();
      const elsewhere = document.createElement("button");
      elsewhere.textContent = "Elsewhere";
      document.body.append(elsewhere);
      await mountMessage({ onDismiss });
      button("Dismiss").focus();
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      elsewhere.focus();
      advance(6000);
      expect(onDismiss).toHaveBeenCalledTimes(1);
      elsewhere.remove();
    });

    it("stays paused when focus moves between controls inside it", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ actionLabel: "Undo", onDismiss });
      button("Undo").focus();
      button("Dismiss").focus();
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it("stays paused while hovered even after focus leaves", async () => {
      const onDismiss = vi.fn();
      await mountMessage({ onDismiss, testId: "msg" });
      fireEvent.mouseEnter(screen.getByTestId("msg"));
      button("Dismiss").focus();
      button("Dismiss").blur();
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it("stops counting when an info message becomes an error, and starts when an error becomes info", async () => {
      const onDismiss = vi.fn();
      const element = await mountMessage({ onDismiss });
      advance(3000);
      element.variant = "error";
      await element.updateComplete;
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      element.variant = "info";
      await element.updateComplete;
      advance(2999);
      expect(onDismiss).not.toHaveBeenCalled();
      advance(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("holds no timer once it has left the page, and counts on if it comes back", async () => {
      const onDismiss = vi.fn();
      const element = await mountMessage({ onDismiss });
      advance(2000);
      element.remove();
      expect(vi.getTimerCount()).toBe(0);
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      document.body.append(element);
      advance(3999);
      expect(onDismiss).not.toHaveBeenCalled();
      advance(1);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });
  });

  describe("focus when it goes away", () => {
    const named = (label: string): HTMLButtonElement => {
      const control = document.createElement("button");
      control.textContent = label;
      document.body.append(control);
      return control;
    };
    let extras: HTMLElement[] = [];

    afterEach(() => {
      for (const extra of extras) {
        extra.remove();
      }
      extras = [];
    });

    const place = (label: string) => {
      const control = named(label);
      extras.push(control);
      return control;
    };

    /** Mounts a message that goes away on Dismiss, as a banner does. */
    async function mountClosing(
      focusFallback?: () => void,
      actionLabel?: string,
    ): Promise<StatusMessageElement> {
      const element = await mountMessage({ focusFallback, actionLabel });
      element.onDismiss = () => element.remove();
      element.onAction = () => element.remove();
      return element;
    }

    it("returns focus to the element focus came from after Dismiss", async () => {
      const before = place("Before");
      await mountClosing();
      before.focus();
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
    });

    it("returns focus to the element focus came from after an action ends it", async () => {
      const before = place("Before");
      await mountClosing(undefined, "Retry");
      before.focus();
      button("Retry").focus();
      fireEvent.click(button("Retry"));
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
    });

    it("falls back to the supplied stop when focus came from nowhere", async () => {
      const map = place("Map");
      await mountClosing(() => map.focus());
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(map);
    });

    it("falls back when the element focus came from is gone", async () => {
      const map = place("Map");
      const outside = place("Outside");
      await mountClosing(() => map.focus());
      outside.focus();
      button("Dismiss").focus();
      outside.remove();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(map);
    });

    it("falls back when the element focus came from cannot take focus", async () => {
      const map = place("Map");
      const before = place("Before");
      await mountClosing(() => map.focus());
      before.focus();
      button("Dismiss").focus();
      before.disabled = true;
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(map);
    });

    it("remembers the real origin across a window switch", async () => {
      const before = place("Before");
      await mountClosing(undefined, "Retry");
      before.focus();
      const retry = button("Retry");
      retry.focus();
      // Switching away and back blurs and refocuses with no related element.
      retry.blur();
      retry.focus();
      fireEvent.click(retry);
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
    });

    it("does not take a control inside the message for the place focus came from", async () => {
      const before = place("Before");
      await mountClosing(undefined, "Retry");
      before.focus();
      button("Retry").focus();
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
    });

    it("still returns focus when the browser reports the blur of the focused button as the message is taken off the page", async () => {
      const before = place("Before");
      const element = await mountClosing();
      before.focus();
      button("Dismiss").focus();
      const box = screen.getByRole("status").parentElement as HTMLElement;
      box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      element.remove();
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
    });

    it("does not hand focus back when the element is only moved, and keeps it where the move left it", async () => {
      const before = place("Before");
      const fallback = vi.fn();
      const element = await mountClosing(fallback);
      before.focus();
      button("Dismiss").focus();
      const parent = document.createElement("div");
      document.body.append(parent);
      parent.append(element);
      await Promise.resolve();
      expect(document.activeElement).not.toBe(before);
      expect(fallback).not.toHaveBeenCalled();
      element.remove();
      await Promise.resolve();
      expect(fallback).not.toHaveBeenCalled();
      parent.remove();
    });

    it("keeps holding focus while the window is blurred, and hands it back when it goes", async () => {
      const before = place("Before");
      const onDismiss = vi.fn();
      const element = await mountClosing();
      element.onDismiss = onDismiss;
      before.focus();
      button("Dismiss").focus();
      vi.spyOn(document, "hasFocus").mockReturnValue(false);
      const box = screen.getByRole("status").parentElement as HTMLElement;
      box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      advance(60000);
      expect(onDismiss).not.toHaveBeenCalled();
      vi.mocked(document.hasFocus).mockReturnValue(true);
      element.onDismiss = () => element.remove();
      element.remove();
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
      vi.restoreAllMocks();
    });

    it("forgets where focus came from once it has left for good", async () => {
      const before = place("Before");
      const elsewhere = place("Elsewhere");
      const fallback = vi.fn();
      const element = await mountClosing(fallback);
      before.focus();
      button("Dismiss").focus();
      elsewhere.focus();
      (document.activeElement as HTMLElement).blur();
      button("Dismiss").focus();
      element.remove();
      await Promise.resolve();
      expect(document.activeElement).not.toBe(before);
      expect(fallback).toHaveBeenCalledTimes(1);
    });

    it("forgets where focus came from once the person has clicked away to nothing", async () => {
      const before = place("Before");
      const fallback = vi.fn();
      const element = await mountClosing(fallback);
      before.focus();
      button("Dismiss").focus();
      (document.activeElement as HTMLElement).blur();
      await Promise.resolve();
      button("Dismiss").focus();
      element.remove();
      await Promise.resolve();
      expect(document.activeElement).not.toBe(before);
      expect(fallback).toHaveBeenCalledTimes(1);
    });

    it("leaves focus alone when the person moved on to nothing before it went", async () => {
      const before = place("Before");
      const fallback = vi.fn();
      const element = await mountClosing(fallback);
      before.focus();
      button("Dismiss").focus();
      const box = screen.getByRole("status").parentElement as HTMLElement;
      box.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      await Promise.resolve();
      (document.activeElement as HTMLElement).blur();
      await Promise.resolve();
      element.remove();
      await Promise.resolve();
      expect(document.activeElement).toBe(document.body);
      expect(fallback).not.toHaveBeenCalled();
    });

    it("leaves focus alone when it was not inside the message", async () => {
      const before = place("Before");
      const fallback = vi.fn();
      await mountClosing(fallback, "Retry");
      button("Retry").focus();
      before.focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(before);
      expect(fallback).not.toHaveBeenCalled();
    });

    it("does not use the fallback when focus returns to where it came from", async () => {
      const before = place("Before");
      const fallback = vi.fn();
      await mountClosing(fallback);
      before.focus();
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(fallback).not.toHaveBeenCalled();
    });

    it("uses the latest fallback", async () => {
      const early = vi.fn();
      const late = vi.fn();
      const element = await mountClosing(early);
      element.focusFallback = late;
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(late).toHaveBeenCalledTimes(1);
      expect(early).not.toHaveBeenCalled();
    });

    it("leaves focus where it is when there is no fallback and nowhere to return to", async () => {
      await mountClosing();
      button("Dismiss").focus();
      fireEvent.click(button("Dismiss"));
      await Promise.resolve();
      expect(document.activeElement).toBe(document.body);
    });
  });
});
