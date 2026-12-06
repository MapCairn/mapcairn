// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { AddressState } from "../../tools/PinCard/pinCardSession";
import type { PinCardElement } from "./PinCardElement";
import { type PinCardView, pinCardContent } from "./pinSectionContent";

const tags = definePrivateElements();
const content = pinCardContent(new FakeMessageCatalogue());

const VIEW: PinCardView = {
  coordinates: "-26.20410, 28.04730",
  address: { status: "idle" },
  copy: "idle",
  canCopy: true,
  canLookUp: true,
};

interface Calls {
  readonly lookUp: () => void;
  readonly copy: () => void;
  readonly clear: () => void;
  readonly addressShown: (address: AddressState, focused: boolean) => void;
}

function calls(): Calls {
  return {
    lookUp: vi.fn(),
    copy: vi.fn(),
    clear: vi.fn(),
    addressShown: vi.fn(),
  };
}

let made = 0;

async function mountCard(
  pin: PinCardView | undefined,
  given: Partial<Calls> = {},
): Promise<{ element: PinCardElement; calls: Calls }> {
  made += 1;
  const element = document.createElement(tags.pinCard) as PinCardElement;
  const all = { ...calls(), ...given };
  element.labelledBy = `panel-title-${made}`;
  element.content = content;
  element.pin = pin;
  element.lookUp = all.lookUp;
  element.copy = all.copy;
  element.clear = all.clear;
  element.addressShown = all.addressShown;
  await mountElement(element);
  return { element, calls: all };
}

async function show(
  element: PinCardElement,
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

describe("the private pin card element", () => {
  afterEach(unmountElements);

  describe("the card", () => {
    it("is an article named by the panel's title, with no heading or close button of its own, drawn in the light DOM", async () => {
      const title = document.createElement("h2");
      title.id = "title-of-the-pin";
      title.textContent = "Dropped pin";
      document.body.append(title);
      const { element } = await mountCard(VIEW);
      element.labelledBy = title.id;
      await element.updateComplete;

      const card = screen.getByRole("article", { name: "Dropped pin" });
      expect(card).toBe(screen.getByTestId("pin-card"));
      expect(card.parentElement).toBe(element);
      expect(within(element).queryByRole("heading")).toBeNull();
      expect(element.shadowRoot).toBeNull();
      title.remove();
    });

    it("draws nothing while there is no pin", async () => {
      await mountCard(undefined);

      expect(screen.queryByTestId("pin-card")).toBeNull();
    });

    it("draws no style attribute anywhere", async () => {
      const { element } = await mountCard(FOUND);
      expect(element.querySelectorAll("[style]")).toHaveLength(0);
      expect(element.hasAttribute("style")).toBe(false);
    });

    it("shows the coordinates as plain text, isolated so they keep their order in right-to-left text", async () => {
      await mountCard(VIEW);
      const coordinates = screen.getByTestId("pin-coordinates");
      expect(coordinates.tagName).toBe("P");
      expect(coordinates.textContent).toBe("-26.20410, 28.04730");
      const figure = coordinates.querySelector("bdi");
      expect(figure?.getAttribute("dir")).toBe("ltr");
      expect(figure?.getAttribute("translate")).toBe("no");
    });

    it("draws new coordinates when the pin moves", async () => {
      const { element } = await mountCard(VIEW);
      await show(element, { ...VIEW, coordinates: "-33.90000, 18.40000" });
      expect(screen.getByTestId("pin-coordinates").textContent).toBe(
        "-33.90000, 18.40000",
      );
    });

    it("clears the pin once for each press", async () => {
      const { calls: given } = await mountCard(VIEW);
      clearButton().click();
      expect(given.clear).toHaveBeenCalledTimes(1);
    });
  });

  describe("copying", () => {
    it("copies from the button, once for each press", async () => {
      const { calls: given } = await mountCard(VIEW);
      const button = copyButton();
      expect(button).toBe(screen.getByTestId("pin-copy"));
      button.click();
      expect(given.copy).toHaveBeenCalledTimes(1);
    });

    it("offers no Copy when the clipboard only stands in", async () => {
      await mountCard({ ...VIEW, canCopy: false });
      expect(screen.queryByTestId("pin-copy")).toBeNull();
      expect(screen.getByTestId("pin-clear")).toBeTruthy();
      expect(screen.getByTestId("pin-lookup")).toBeTruthy();
    });

    it("shows nothing before anything is copied", async () => {
      await mountCard(VIEW);
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
    });

    it("says Copied with an icon after a copy", async () => {
      await mountCard({ ...VIEW, copy: "copied" });
      const feedback = screen.getByTestId("pin-copy-feedback");
      expect(feedback.textContent).toBe("Copied");
      expect(feedback.querySelector("svg")).not.toBeNull();
    });

    it("says Could not copy with an icon after a failed copy", async () => {
      await mountCard({ ...VIEW, copy: "failed" });
      const feedback = screen.getByTestId("pin-copy-feedback");
      expect(feedback.textContent).toBe("Could not copy");
      expect(feedback.querySelector("svg")).not.toBeNull();
    });

    it("replaces one with the other and takes it away when the card forgets it", async () => {
      const { element } = await mountCard({ ...VIEW, copy: "failed" });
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
      const { calls: given } = await mountCard(VIEW);
      const button = lookupButton();
      expect(button).toBe(screen.getByTestId("pin-lookup"));
      const note = screen.getByTestId("pin-lookup-note");
      expect(note.textContent).toBe(content.lookupNote);
      expect(button.getAttribute("aria-describedby")).toBe(note.id);
      expect(note.id).not.toBe("");
      button.click();
      expect(given.lookUp).toHaveBeenCalledTimes(1);
    });

    it("gives each card's note its own id, so two maps keep theirs", async () => {
      await mountCard(VIEW);
      await mountCard(VIEW);
      const ids = screen
        .getAllByTestId("pin-lookup-note")
        .map((note) => note.id);
      expect(new Set(ids).size).toBe(2);
    });

    it("shows nothing under the button when the note is empty", async () => {
      const { element } = await mountCard(VIEW);
      element.content = { ...content, lookupNote: "" };
      await element.updateComplete;
      expect(screen.getByTestId("pin-lookup-note")).toBeEmptyDOMElement();
    });

    it("is busy and says so while the lookup runs, and a second press does nothing", async () => {
      const { calls: given } = await mountCard({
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
      await mountCard(FOUND);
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
      await mountCard({ ...VIEW, address: { status: "none" } });
      expect(screen.getByTestId("pin-address").textContent).toBe(
        "No address found here.",
      );
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
    });

    it("shows a clear error with an icon, and Try again, which keeps the note", async () => {
      const { calls: given } = await mountCard({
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
      await mountCard({ ...VIEW, canLookUp: false });
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
      expect(screen.queryByTestId("pin-lookup-note")).toBeNull();
      expect(screen.getByTestId("pin-copy")).toBeTruthy();
      expect(screen.getByTestId("pin-coordinates").textContent).toBe(
        VIEW.coordinates,
      );
    });

    it("goes back to the button when the pin forgets the answer", async () => {
      const { element } = await mountCard(FOUND);
      await show(element, VIEW);
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(lookupButton()).toBeTruthy();
    });
  });

  describe("telling where the address went", () => {
    it("takes focus on the address when the button it replaces had it, and says it was shown", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      lookupButton().focus();

      await show(element, FOUND);

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        true,
      );
    });

    it("leaves focus where it is, and says so, when it is on something else", async () => {
      const { element, calls: given } = await mountCard(VIEW);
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
      const { element, calls: given } = await mountCard(VIEW);
      expect(document.activeElement).toBe(document.body);

      await show(element, FOUND);

      expect(document.activeElement).toBe(document.body);
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        false,
      );
    });

    it("counts a press that a browser gave no focus as the button having it", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      lookupButton().click();

      await show(element, FOUND);

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        FOUND.address,
        true,
      );
    });

    it("does the same for no address", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      lookupButton().focus();

      await show(element, { ...VIEW, address: { status: "none" } });

      expect(document.activeElement).toBe(screen.getByTestId("pin-address"));
      expect(given.addressShown).toHaveBeenCalledExactlyOnceWith(
        { status: "none" },
        true,
      );
    });

    it("says nothing while looking up or after a failure, which the session announces itself", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      await show(element, { ...VIEW, address: { status: "loading" } });
      await show(element, { ...VIEW, address: { status: "error" } });
      expect(given.addressShown).not.toHaveBeenCalled();
    });

    it("says it once for an answer, however often the card draws again", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      await show(element, FOUND);
      await show(element, { ...FOUND, copy: "copied" });
      await show(element, { ...FOUND, copy: "idle" });
      expect(given.addressShown).toHaveBeenCalledTimes(1);
    });

    it("says it again for the next answer, after the card forgot the last", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      await show(element, FOUND);
      await show(element, VIEW);
      await show(element, FOUND);
      expect(given.addressShown).toHaveBeenCalledTimes(2);
    });

    it("says it again for a different address", async () => {
      const { element, calls: given } = await mountCard(FOUND);
      await show(element, {
        ...FOUND,
        address: { status: "found", text: "2 Other Road" },
      });
      expect(given.addressShown).toHaveBeenCalledTimes(2);
    });

    it("does not move focus or speak when the pin is cleared", async () => {
      const { element, calls: given } = await mountCard(VIEW);
      await show(element, undefined);
      expect(given.addressShown).not.toHaveBeenCalled();
    });

    it("does nothing when the card has no callback set", async () => {
      const element = document.createElement(tags.pinCard) as PinCardElement;
      element.content = content;
      element.pin = VIEW;
      await mountElement(element);

      for (const id of ["pin-lookup", "pin-copy", "pin-clear"]) {
        screen.getByTestId(id).click();
      }
      await show(element, FOUND);

      expect(screen.getByTestId("pin-address")).toBeTruthy();
    });
  });
});
