// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { AddressState } from "../../tools/PinCard/pinCardSession";
import type { PinSectionElement } from "./PinSectionElement";
import { type PinCardView, pinSectionContent } from "./pinSectionContent";

const tags = definePrivateElements();
const content = pinSectionContent(new FakeMessageCatalogue());

const VIEW: PinCardView = {
  coordinates: "-26.20410, 28.04730",
  address: { status: "idle" },
  copy: "idle",
  canCopy: true,
  canLookUp: true,
};

interface Calls {
  readonly dropPin: () => void;
  readonly lookUp: () => void;
  readonly copy: () => void;
  readonly clear: () => void;
  readonly addressShown: (address: AddressState, focused: boolean) => void;
}

function calls(): Calls {
  return {
    dropPin: vi.fn(),
    lookUp: vi.fn(),
    copy: vi.fn(),
    clear: vi.fn(),
    addressShown: vi.fn(),
  };
}

let made = 0;

async function mountPin(
  pin: PinCardView | undefined,
  given: Partial<Calls> & { readonly headingLevel?: 2 | 3 | 4 | 5 | 6 } = {},
): Promise<{ element: PinSectionElement; calls: Calls }> {
  made += 1;
  const element = document.createElement(tags.pin) as PinSectionElement;
  const all = { ...calls(), ...given };
  element.headingId = `pin-heading-${made}`;
  element.headingLevel = given.headingLevel ?? 3;
  element.content = content;
  element.pin = pin;
  element.dropPin = all.dropPin;
  element.lookUp = all.lookUp;
  element.copy = all.copy;
  element.clear = all.clear;
  element.addressShown = all.addressShown;
  await mountElement(element);
  return { element, calls: all };
}

async function show(
  element: PinSectionElement,
  pin: PinCardView | undefined,
): Promise<void> {
  element.pin = pin;
  await element.updateComplete;
}

const lookupButton = () =>
  screen.getByRole("button", { name: "Look up address" });
const copyButton = () =>
  screen.getByRole("button", { name: "Copy coordinates" });
const clearButton = () => screen.getByRole("button", { name: "Clear pin" });
const FOUND: PinCardView = {
  ...VIEW,
  address: { status: "found", text: "1 Main Street, Johannesburg" },
};

describe("the private pin section element", () => {
  afterEach(unmountElements);

  describe("the section", () => {
    it("is a region named Pin with an h3, drawn in the light DOM with its test id", async () => {
      const { element } = await mountPin(undefined);

      const region = screen.getByRole("region", { name: "Pin" });
      expect(region).toBe(screen.getByTestId("sheet-section-pin"));
      expect(region.parentElement).toBe(element);
      expect(element.shadowRoot).toBeNull();
      expect(screen.getByRole("heading", { name: "Pin", level: 3 })).toBe(
        element.heading,
      );
      expect(element.heading?.getAttribute("tabindex")).toBe("-1");
    });

    it("follows the heading level it is given, and puts the card one below it", async () => {
      await mountPin(VIEW, { headingLevel: 4 });

      expect(
        screen.getByRole("heading", { name: "Pin", level: 4 }),
      ).toBeTruthy();
      expect(
        screen.getByRole("heading", { name: "Dropped pin", level: 5 }),
      ).toBeTruthy();
    });

    it("drops a pin from the button, with or without one on the map", async () => {
      const { element, calls: given } = await mountPin(undefined);
      const button = screen.getByRole("button", {
        name: "Drop pin at map centre",
      });
      expect(button).toBe(screen.getByTestId("drop-pin-button"));
      button.click();
      expect(given.dropPin).toHaveBeenCalledTimes(1);

      await show(element, VIEW);
      screen.getByTestId("drop-pin-button").click();
      expect(given.dropPin).toHaveBeenCalledTimes(2);
    });

    it("does nothing when the button is pressed before a callback is set", async () => {
      const element = document.createElement(tags.pin) as PinSectionElement;
      element.content = content;
      await mountElement(element);
      expect(() => screen.getByTestId("drop-pin-button").click()).not.toThrow();
    });

    it("has neither the note nor the card while there is no pin", async () => {
      await mountPin(undefined);
      expect(screen.queryByTestId("pin-note")).toBeNull();
      expect(screen.queryByTestId("pin-card")).toBeNull();
      expect(screen.queryByText("A pin is on the map.")).toBeNull();
    });

    it("notes that a pin is on the map, as plain text, and draws the card after the button", async () => {
      await mountPin(VIEW);
      const note = screen.getByTestId("pin-note");
      expect(note.tagName).toBe("P");
      expect(note.textContent).toBe("A pin is on the map.");
      expect(note.hasAttribute("aria-live")).toBe(false);
      expect(note.hasAttribute("role")).toBe(false);
      const button = screen.getByTestId("drop-pin-button");
      const card = screen.getByTestId("pin-card");
      expect(
        button.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        note.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("draws no style attribute anywhere", async () => {
      const { element } = await mountPin(FOUND);
      expect(element.querySelectorAll("[style]")).toHaveLength(0);
      expect(element.hasAttribute("style")).toBe(false);
    });
  });

  describe("the card", () => {
    it("has a Dropped pin heading that script can focus and the tab key skips", async () => {
      await mountPin(VIEW);
      const heading = screen.getByRole("heading", { name: "Dropped pin" });
      expect(heading).toBe(screen.getByTestId("pin-card-heading"));
      expect(heading.getAttribute("tabindex")).toBe("-1");
      heading.focus();
      expect(document.activeElement).toBe(heading);
    });

    it("shows the coordinates as plain text, isolated so they keep their order in right-to-left text", async () => {
      await mountPin(VIEW);
      const coordinates = screen.getByTestId("pin-coordinates");
      expect(coordinates.tagName).toBe("P");
      expect(coordinates.textContent).toBe("-26.20410, 28.04730");
      const figure = coordinates.querySelector("bdi");
      expect(figure?.getAttribute("dir")).toBe("ltr");
      expect(figure?.getAttribute("translate")).toBe("no");
    });

    it("draws new coordinates when the pin moves", async () => {
      const { element } = await mountPin(VIEW);
      await show(element, { ...VIEW, coordinates: "-33.90000, 18.40000" });
      expect(screen.getByTestId("pin-coordinates").textContent).toBe(
        "-33.90000, 18.40000",
      );
    });

    it("focuses its heading without scrolling when asked, and does nothing without a card", async () => {
      const { element } = await mountPin(undefined);
      expect(() => element.focusCard()).not.toThrow();
      expect(document.activeElement).toBe(document.body);

      await show(element, VIEW);
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      element.focusCard();
      expect(document.activeElement).toBe(
        screen.getByTestId("pin-card-heading"),
      );
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      focus.mockRestore();
    });

    it("moves focus to the section's heading before it clears the pin, so focus has somewhere to be when the card goes", async () => {
      const seen: (Element | null)[] = [];
      const { element } = await mountPin(VIEW, {
        clear: () => seen.push(document.activeElement),
      });
      clearButton().focus();

      clearButton().click();

      expect(seen).toEqual([element.heading]);
    });

    it("clears the pin once for each press", async () => {
      const { calls: given } = await mountPin(VIEW);
      clearButton().click();
      expect(given.clear).toHaveBeenCalledTimes(1);
    });
  });

  describe("copying", () => {
    it("copies from the button, once for each press", async () => {
      const { calls: given } = await mountPin(VIEW);
      const button = copyButton();
      expect(button).toBe(screen.getByTestId("pin-copy"));
      button.click();
      expect(given.copy).toHaveBeenCalledTimes(1);
    });

    it("offers no Copy when the clipboard only stands in", async () => {
      await mountPin({ ...VIEW, canCopy: false });
      expect(screen.queryByTestId("pin-copy")).toBeNull();
      expect(screen.getByTestId("pin-clear")).toBeTruthy();
      expect(screen.getByTestId("pin-lookup")).toBeTruthy();
    });

    it("shows nothing before anything is copied", async () => {
      await mountPin(VIEW);
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
    });

    it("says Copied with an icon after a copy", async () => {
      await mountPin({ ...VIEW, copy: "copied" });
      const feedback = screen.getByTestId("pin-copy-feedback");
      expect(feedback.textContent).toBe("Copied");
      expect(feedback.querySelector("svg")).not.toBeNull();
    });

    it("says Could not copy with an icon after a failed copy", async () => {
      await mountPin({ ...VIEW, copy: "failed" });
      const feedback = screen.getByTestId("pin-copy-feedback");
      expect(feedback.textContent).toBe("Could not copy");
      expect(feedback.querySelector("svg")).not.toBeNull();
    });

    it("replaces one with the other and takes it away when the card forgets it", async () => {
      const { element } = await mountPin({ ...VIEW, copy: "failed" });
      await show(element, { ...VIEW, copy: "copied" });
      expect(screen.getByTestId("pin-copy-feedback").textContent).toBe(
        "Copied",
      );
      await show(element, VIEW);
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
    });
  });

  describe("the address lookup", () => {
    it("offers Look up address and says what is sent and to whom, as the button's description", async () => {
      const { calls: given } = await mountPin(VIEW);
      const button = lookupButton();
      expect(button).toBe(screen.getByTestId("pin-lookup"));
      const note = screen.getByTestId("pin-lookup-note");
      expect(note.textContent).toBe(content.card.lookupNote);
      expect(button.getAttribute("aria-describedby")).toBe(note.id);
      expect(note.id).not.toBe("");
      button.click();
      expect(given.lookUp).toHaveBeenCalledTimes(1);
    });

    it("gives each section's note its own id, so two maps keep theirs", async () => {
      await mountPin(VIEW);
      await mountPin(VIEW);
      const ids = screen
        .getAllByTestId("pin-lookup-note")
        .map((note) => note.id);
      expect(new Set(ids).size).toBe(2);
    });

    it("shows nothing under the button when the note is empty", async () => {
      made += 1;
      const element = document.createElement(tags.pin) as PinSectionElement;
      element.headingId = `pin-heading-${made}`;
      element.content = {
        ...content,
        card: { ...content.card, lookupNote: "" },
      };
      element.pin = VIEW;
      await mountElement(element);
      expect(screen.getByTestId("pin-lookup-note")).toBeEmptyDOMElement();
    });

    it("is busy and says so while the lookup runs, and a second press does nothing", async () => {
      const { calls: given } = await mountPin({
        ...VIEW,
        address: { status: "loading" },
      });
      expect(lookupButton().getAttribute("aria-busy")).toBe("true");
      expect(screen.getByTestId("pin-address-loading").textContent).toBe(
        "Looking up the address",
      );
      lookupButton().click();
      expect(given.lookUp).not.toHaveBeenCalled();
      expect(screen.queryByTestId("pin-address")).toBeNull();
    });

    it("shows the address, in its own isolate, in place of the button and the note", async () => {
      await mountPin(FOUND);
      const address = screen.getByTestId("pin-address");
      expect(address.textContent).toBe("1 Main Street, Johannesburg");
      expect(address.querySelector("bdi")?.textContent).toBe(
        "1 Main Street, Johannesburg",
      );
      expect(address.getAttribute("tabindex")).toBe("-1");
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
      expect(screen.queryByTestId("pin-lookup-note")).toBeNull();
      expect(screen.queryByTestId("pin-address-loading")).toBeNull();
    });

    it("says No address found here. when there is none", async () => {
      await mountPin({ ...VIEW, address: { status: "none" } });
      expect(screen.getByTestId("pin-address").textContent).toBe(
        "No address found here.",
      );
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
    });

    it("shows a clear error with an icon, and Try again, which keeps the note", async () => {
      const { calls: given } = await mountPin({
        ...VIEW,
        address: { status: "error" },
      });
      const error = screen.getByTestId("pin-address-error");
      expect(error.textContent).toBe(
        "Could not look up the address. Check your connection and try again.",
      );
      expect(error.querySelector("svg")).not.toBeNull();
      const retry = screen.getByRole("button", { name: "Try again" });
      expect(retry).toBe(screen.getByTestId("pin-lookup-retry"));
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
      expect(screen.getByTestId("pin-lookup-note")).toBeTruthy();
      retry.click();
      expect(given.lookUp).toHaveBeenCalledTimes(1);
    });

    it("offers no lookup, and no note about it, when the search only stands in", async () => {
      await mountPin({ ...VIEW, canLookUp: false });
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
      expect(screen.queryByTestId("pin-lookup-note")).toBeNull();
      expect(screen.getByTestId("pin-copy")).toBeTruthy();
      expect(screen.getByTestId("pin-coordinates").textContent).toBe(
        VIEW.coordinates,
      );
    });

    it("goes back to the button when the pin forgets the answer", async () => {
      const { element } = await mountPin(FOUND);
      await show(element, VIEW);
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(lookupButton()).toBeTruthy();
    });
  });

  describe("telling where the address went", () => {
    it("takes focus on the address when the button it replaces had it, and says it was shown", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      lookupButton().focus();

      await show(element, FOUND);

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        true,
      );
    });

    it("leaves focus where it is, and says so, when it is on something else", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      lookupButton().focus();
      clearButton().focus();

      await show(element, FOUND);

      expect(document.activeElement).toBe(clearButton());
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        false,
      );
    });

    it("announces, and does not take focus, when focus is on the page but the button never had it", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      expect(document.activeElement).toBe(document.body);

      await show(element, FOUND);

      expect(document.activeElement).toBe(document.body);
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        false,
      );
    });

    it("counts a press that a browser gave no focus as the button having it", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      lookupButton().click();

      await show(element, FOUND);

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        true,
      );
    });

    it("does the same for no address", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      lookupButton().focus();

      await show(element, { ...VIEW, address: { status: "none" } });

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        { status: "none" },
        true,
      );
    });

    it("says nothing while looking up or after a failure, which the session announces itself", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      await show(element, { ...VIEW, address: { status: "loading" } });
      await show(element, { ...VIEW, address: { status: "error" } });
      expect(given.addressShown).not.toHaveBeenCalled();
    });

    it("says it once for an answer, however often the card draws again", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      await show(element, FOUND);
      await show(element, { ...FOUND, copy: "copied" });
      await show(element, { ...FOUND, copy: "idle" });
      expect(given.addressShown).toHaveBeenCalledTimes(1);
    });

    it("says it again for the next answer, after the card forgot the last", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      await show(element, FOUND);
      await show(element, VIEW);
      await show(element, FOUND);
      expect(given.addressShown).toHaveBeenCalledTimes(2);
    });

    it("says it again for a different address", async () => {
      const { element, calls: given } = await mountPin(FOUND);
      await show(element, {
        ...FOUND,
        address: { status: "found", text: "2 Other Road" },
      });
      expect(given.addressShown).toHaveBeenCalledTimes(2);
    });

    it("does not move focus or speak when the pin is cleared", async () => {
      const { element, calls: given } = await mountPin(VIEW);
      await show(element, undefined);
      expect(given.addressShown).not.toHaveBeenCalled();
    });

    it("does nothing when the card has no callback set", async () => {
      made += 1;
      const element = document.createElement(tags.pin) as PinSectionElement;
      element.headingId = `pin-heading-${made}`;
      element.content = content;
      element.pin = VIEW;
      await mountElement(element);
      await show(element, FOUND);
      expect(screen.getByTestId("pin-address")).toBeTruthy();
    });
  });
});
