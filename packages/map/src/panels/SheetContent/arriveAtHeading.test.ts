// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arriveAtHeading } from "./arriveAtHeading";

const original = Element.prototype.scrollIntoView;
let scrollIntoView: ReturnType<typeof vi.fn>;

function focusable(tag = "button"): HTMLElement {
  const element = document.createElement(tag);
  element.tabIndex = -1;
  document.body.append(element);
  return element;
}

beforeEach(() => {
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView as never;
});

afterEach(() => {
  Element.prototype.scrollIntoView = original;
  document.body.replaceChildren();
});

describe("arriveAtHeading", () => {
  it("does nothing for a section that is not drawn", () => {
    arriveAtHeading(null, null, false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("focuses and scrolls to the heading while focus is where it was", () => {
    const heading = focusable("h3");
    const held = focusable();
    held.focus();
    arriveAtHeading(heading, held, false);
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it("scrolls what it is told to instead of the heading, and still focuses the heading", () => {
    const heading = focusable("h3");
    const top = focusable("div");
    arriveAtHeading(heading, document.body, false, top);
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollIntoView.mock.contexts[0]).toBe(top);
  });

  it("focuses the heading when nothing had focus and nothing has it", () => {
    const heading = focusable("h3");
    arriveAtHeading(heading, document.body, false);
    expect(heading).toHaveFocus();
  });

  it("leaves focus where something else put it, and scrolls all the same", () => {
    const heading = focusable("h3");
    const held = focusable();
    const taken = focusable();
    held.focus();
    taken.focus();
    arriveAtHeading(heading, held, true);
    expect(taken).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "start",
      behavior: "auto",
    });
  });

  it("takes focus that fell to the page because the control that had it left", () => {
    const heading = focusable("h3");
    const held = focusable();
    held.focus();
    held.remove();
    arriveAtHeading(heading, held, false);
    expect(heading).toHaveFocus();
  });

  it("leaves focus alone when the control that had it left and something else has it", () => {
    const heading = focusable("h3");
    const held = focusable();
    const taken = focusable();
    held.focus();
    held.remove();
    taken.focus();
    arriveAtHeading(heading, held, false);
    expect(taken).toHaveFocus();
  });
});
