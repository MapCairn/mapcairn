// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { button as buttonRecipe } from "../../ui/Button/Button.css";
import { surface } from "../../ui/Surface/Surface.css";
import type { TourCardElement } from "./TourCardElement";
import type { TourCardContent } from "./tourCardContent";

const tags = definePrivateElements();

const WELCOME: TourCardContent = {
  heading: "New here?",
  text: "A short tour shows how.",
  progress: null,
  buttons: [
    { action: "take", variant: "primary", label: "Take the tour" },
    { action: "dismiss", variant: "secondary", label: "Skip" },
  ],
};
const STEP: TourCardContent = {
  heading: "Turn on a layer",
  text: "Open Map options.",
  progress: "Step 1 of 2",
  buttons: [
    { action: "next", variant: "primary", label: "Next" },
    { action: "dismiss", variant: "quiet", label: "Skip tour" },
  ],
};

interface CardProperties {
  readonly content?: TourCardContent;
  readonly take?: () => void;
  readonly next?: () => void;
  readonly dismiss?: () => void;
}

async function mountCard(
  properties: CardProperties = {},
): Promise<TourCardElement> {
  const element = document.createElement(tags.tour) as TourCardElement;
  element.content = properties.content ?? WELCOME;
  element.take = properties.take;
  element.next = properties.next;
  element.dismiss = properties.dismiss;
  return mountElement(element);
}

describe("the private tour card element", () => {
  afterEach(unmountElements);

  it("is a region named by its heading, drawn in the light DOM on a floating surface", async () => {
    const element = await mountCard();

    const region = screen.getByRole("region", { name: "New here?" });
    expect(region.tagName).toBe("SECTION");
    expect(region.parentElement).toBe(element);
    expect(region.getAttribute("data-testid")).toBe("tour-card");
    expect(region.className).toContain(
      surface({ variant: "floating", radius: "control" }),
    );
    expect(region).toHaveTextContent("A short tour shows how.");
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("draws the heading as an h2 that can take script focus but is not a tab stop", async () => {
    const element = await mountCard();

    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(element.heading).toBe(heading);
    expect(
      screen
        .getByRole("region", { name: "New here?" })
        .getAttribute("aria-labelledby"),
    ).toBe(heading.id);
    expect(heading.id).not.toBe("");
  });

  it("gives each card its own heading id, named by the element's own tag so another copy of the package cannot repeat it", async () => {
    const first = await mountCard();
    const second = await mountCard();

    expect(first.heading?.id).not.toBe(second.heading?.id);
    expect(first.heading?.id.startsWith(`${first.localName}-`)).toBe(true);
  });

  it("draws the progress only when it is given", async () => {
    const element = await mountCard();
    expect(screen.queryByText(/Step/)).toBeNull();

    element.content = STEP;
    await element.updateComplete;

    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Turn on a layer" }),
    ).toBeInTheDocument();
  });

  it("draws one button for each in the content, in order, with the fill it names", async () => {
    await mountCard();

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      "Take the tour",
      "Skip",
    ]);
    expect(buttons[0]?.className).toBe(buttonRecipe({ variant: "primary" }));
    expect(buttons[1]?.className).toBe(buttonRecipe({ variant: "secondary" }));
  });

  it("draws the quiet fill for a step's Skip tour", async () => {
    await mountCard({ content: STEP });

    expect(screen.getByRole("button", { name: "Skip tour" }).className).toBe(
      buttonRecipe({ variant: "quiet" }),
    );
  });

  it("calls take, and only take, from the button that takes the tour", async () => {
    const take = vi.fn();
    const next = vi.fn();
    const dismiss = vi.fn();
    await mountCard({ take, next, dismiss });

    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));

    expect(take).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("calls next, and only next, from Next", async () => {
    const take = vi.fn();
    const next = vi.fn();
    const dismiss = vi.fn();
    await mountCard({ content: STEP, take, next, dismiss });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(next).toHaveBeenCalledOnce();
    expect(take).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("calls dismiss, and only dismiss, from Skip and from Skip tour", async () => {
    const take = vi.fn();
    const next = vi.fn();
    const dismiss = vi.fn();
    const element = await mountCard({ take, next, dismiss });

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    element.content = STEP;
    await element.updateComplete;
    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));

    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(take).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("does nothing, and does not fail, when its parent has set no callback", async () => {
    await mountCard();

    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    expect(screen.getByRole("region")).toBeInTheDocument();
  });

  it("dismisses on Escape and prevents the default, so nothing else closes", async () => {
    const dismiss = vi.fn();
    await mountCard({ dismiss });

    const notPrevented = fireEvent.keyDown(
      screen.getByRole("button", { name: "Take the tour" }),
      { key: "Escape" },
    );

    expect(notPrevented).toBe(false);
    expect(dismiss).toHaveBeenCalledOnce();
  });

  it("leaves an Escape that was already handled alone", async () => {
    const dismiss = vi.fn();
    await mountCard({ dismiss });
    const handled = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();

    screen.getByRole("button", { name: "Skip" }).dispatchEvent(handled);

    expect(dismiss).not.toHaveBeenCalled();
  });

  it("ignores other keys", async () => {
    const dismiss = vi.fn();
    await mountCard({ dismiss });

    const notPrevented = fireEvent.keyDown(
      screen.getByRole("button", { name: "Skip" }),
      { key: "ArrowRight" },
    );

    expect(notPrevented).toBe(true);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("keeps the same heading node, so focus on it survives a new step", async () => {
    const element = await mountCard();
    const heading = element.heading as HTMLElement;
    heading.focus();

    element.content = STEP;
    await element.updateComplete;

    expect(element.heading).toBe(heading);
    expect(document.activeElement).toBe(heading);
    expect(heading.textContent).toBe("Turn on a layer");
  });

  it("takes no focus when it joins the page", async () => {
    await mountCard();

    expect(document.activeElement).toBe(document.body);
  });

  it("has no heading before it has drawn", () => {
    const element = document.createElement(tags.tour) as TourCardElement;

    expect(element.heading).toBeNull();
  });
});
