// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import type { CatalogueStatusElement } from "./CatalogueStatusElement";
import type { CatalogueStatusWords } from "./catalogueStatusView";
import type { CatalogueView } from "./catalogueView";
import * as styles from "./Layers.css";

const tags = definePrivateElements();

const WORDS: CatalogueStatusWords = {
  loading: "Loading layers",
  failure: "Layers could not be loaded.",
  empty: "No layers are available.",
  skipped: "2 layers could not be shown",
  tryAgain: "Try again",
};

const READY: CatalogueView = {
  status: "ready",
  skipped: 0,
  refresh: "idle",
  failed: false,
  awaited: true,
};
const LOADING: CatalogueView = { ...READY, status: "loading" };
const FAILED: CatalogueView = { ...READY, status: "failed", failed: true };
const REFRESHING: CatalogueView = { ...READY, refresh: "loading" };
const REFRESH_FAILED: CatalogueView = {
  ...READY,
  refresh: "failed",
  failed: true,
};

async function mountStatus(catalogue: CatalogueView, layerCount = 0) {
  const element = document.createElement(
    tags.catalogueStatus,
  ) as CatalogueStatusElement;
  const retry = vi.fn();
  const recovered = vi.fn();
  element.catalogue = catalogue;
  element.layerCount = layerCount;
  element.words = WORDS;
  element.retry = retry;
  element.recovered = recovered;
  await mountElement(element);
  return { element, retry, recovered };
}

async function show(
  element: CatalogueStatusElement,
  catalogue: CatalogueView,
  layerCount = 0,
) {
  element.catalogue = catalogue;
  element.layerCount = layerCount;
  await element.updateComplete;
}

const tryAgain = () => screen.getByRole("button", { name: "Try again" });

afterEach(() => {
  vi.restoreAllMocks();
  unmountElements();
});

describe("the private catalogue status element", () => {
  it("is drawn in the light DOM with no style, and draws nothing for a ready list of layers", async () => {
    const { element } = await mountStatus(READY, 3);

    expect(element.shadowRoot).toBeNull();
    expect(element.querySelector("*")).toBeNull();
    expect(element.querySelector("[style]")).toBeNull();
  });

  describe("loading", () => {
    it("says so as plain text with a spinning loader, not as a live region", async () => {
      const { element } = await mountStatus(LOADING);

      const line = screen.getByTestId("catalogue-status");
      expect(line.localName).toBe("p");
      expect(line.className).toBe(styles.status);
      expect(line.textContent).toBe("Loading layers");
      expect(line.querySelector("svg")?.getAttribute("class")).toContain(
        "spinning",
      );
      expect(element.querySelector("[aria-live], [role=status]")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("says nothing for a refresh that the host started and that is only loading", async () => {
      const { element } = await mountStatus(REFRESHING, 3);

      expect(element.querySelector("*")).toBeNull();
    });
  });

  describe("empty and skipped", () => {
    it("says no layers are available for a ready, empty list", async () => {
      await mountStatus(READY, 0);

      expect(screen.getByTestId("catalogue-status")).toHaveTextContent(
        /^No layers are available\.$/,
      );
    });

    it("says how many definitions could not be shown, with the layers still shown", async () => {
      await mountStatus({ ...READY, skipped: 2 }, 3);

      const line = screen.getByTestId("catalogue-skipped");
      expect(line.localName).toBe("p");
      expect(line.className).toBe(styles.status);
      expect(line).toHaveTextContent("2 layers could not be shown");
      expect(screen.queryByTestId("catalogue-status")).toBeNull();
    });

    it("draws the skipped line as a status with a warning icon, not as a bare line of text", async () => {
      await mountStatus({ ...READY, skipped: 2 }, 3);

      const line = screen.getByTestId("catalogue-skipped");
      expect(line.querySelector(`.${styles.statusWaiting} svg`)).not.toBeNull();
      expect(line.querySelector(`.${styles.statusWaiting}`)).toHaveTextContent(
        "layers could not be shown",
      );
    });

    it("says both, empty first, when neither a layer nor a definition could be shown", async () => {
      const { element } = await mountStatus({ ...READY, skipped: 2 }, 0);

      const lines = [...element.querySelectorAll("p")].map(
        (line) => line.textContent,
      );
      expect(lines).toEqual([
        "No layers are available.",
        "2 layers could not be shown",
      ]);
    });
  });

  describe("a failed load", () => {
    it("says what failed with a warning icon in the danger style, and a secondary Try again", async () => {
      await mountStatus(FAILED);

      const row = screen.getByTestId("catalogue-status");
      expect(row.localName).toBe("div");
      expect(row.className).toBe(styles.status);
      const failure = row.querySelector(`.${styles.statusError}`);
      expect(failure?.textContent).toBe("Layers could not be loaded.");
      expect(failure?.querySelector("svg")).not.toBeNull();
      expect(tryAgain()).toBe(screen.getByTestId("catalogue-retry"));
      expect(tryAgain().className).toContain("secondary");
      expect(tryAgain()).not.toHaveAttribute("aria-busy");
    });

    it("says a failed refresh in its own words, with the last list shown", async () => {
      const { element } = await mountStatus(REFRESH_FAILED, 3);
      element.words = { ...WORDS, failure: "Layers could not be updated." };
      await element.updateComplete;

      expect(
        screen
          .getByTestId("catalogue-status")
          .querySelector(`.${styles.statusError}`)?.textContent,
      ).toBe("Layers could not be updated.");
    });

    it("calls retry for a press, and keeps the button while it waits to load", async () => {
      const { retry } = await mountStatus(FAILED);

      tryAgain().click();

      expect(retry).toHaveBeenCalledOnce();
      expect(tryAgain()).toBeInTheDocument();
    });
  });

  describe("retrying", () => {
    it("keeps Try again, busy, with the loading words in place of the failure, while it retries", async () => {
      const { element } = await mountStatus(FAILED);
      tryAgain().click();

      await show(element, { ...LOADING, failed: true });

      const row = screen.getByTestId("catalogue-status");
      expect(row.querySelector(`.${styles.statusError}`)).toBeNull();
      expect(row.querySelector("span")?.textContent).toBe("Loading layers");
      expect(tryAgain()).toHaveAttribute("aria-busy", "true");
    });

    it("does not call retry while busy", async () => {
      const { element, retry } = await mountStatus(FAILED);
      tryAgain().click();
      await show(element, { ...LOADING, failed: true });

      tryAgain().click();

      expect(retry).toHaveBeenCalledOnce();
    });

    it("keeps the same button, and its focus, when the retry fails again", async () => {
      const { element } = await mountStatus(FAILED);
      const button = tryAgain();
      button.focus();
      button.click();
      await show(element, { ...LOADING, failed: true });
      await show(element, FAILED);

      expect(tryAgain()).toBe(button);
      expect(button).toHaveFocus();
      expect(button).not.toHaveAttribute("aria-busy");
      expect(
        screen
          .getByTestId("catalogue-status")
          .querySelector(`.${styles.statusError}`)?.textContent,
      ).toBe("Layers could not be loaded.");
    });

    it("does not show the retry for a refresh that nobody pressed Try again for", async () => {
      const { element } = await mountStatus(READY, 3);

      await show(element, REFRESHING, 3);

      expect(element.querySelector("*")).toBeNull();
    });

    it("keeps Try again busy when a retry of a failed refresh loads the list again", async () => {
      const { element } = await mountStatus(REFRESH_FAILED, 3);
      tryAgain().click();

      await show(element, { ...REFRESHING, failed: false }, 3);

      expect(tryAgain()).toHaveAttribute("aria-busy", "true");
    });
  });

  describe("keeping focus on the page when Try again goes", () => {
    it("calls recovered when Try again had focus and the catalogue recovers", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().focus();

      await show(element, READY, 3);

      expect(screen.queryByTestId("catalogue-retry")).toBeNull();
      expect(recovered).toHaveBeenCalledOnce();
    });

    it("calls recovered when a retry the button started recovers, though a browser gave the press no focus", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().click();
      await show(element, { ...LOADING, failed: true });

      await show(element, READY, 3);

      expect(recovered).toHaveBeenCalledOnce();
    });

    it("calls recovered when a retry recovers while the host's own refresh shows nothing", async () => {
      const { element, recovered } = await mountStatus(REFRESH_FAILED, 3);
      tryAgain().click();
      await show(element, { ...REFRESHING, failed: false }, 3);

      await show(element, READY, 3);

      expect(recovered).toHaveBeenCalledOnce();
    });

    it("calls recovered for a refresh the host started that recovers, when Try again had focus", async () => {
      const { element, recovered } = await mountStatus(REFRESH_FAILED, 3);
      tryAgain().focus();

      await show(element, READY, 3);

      expect(recovered).toHaveBeenCalledOnce();
    });

    it("calls recovered when the browser blurs Try again as the draw takes it off the page, while it is still on it", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().focus();
      const remove = Element.prototype.remove;
      vi.spyOn(Element.prototype, "remove").mockImplementation(function (
        this: Element,
      ) {
        if (this.getAttribute("data-testid") === "catalogue-status") {
          this.querySelector("button")?.dispatchEvent(
            new FocusEvent("focusout", { bubbles: true }),
          );
        }
        remove.call(this);
      });

      await show(element, READY, 3);

      expect(recovered).toHaveBeenCalledOnce();
    });

    it("does not call recovered when the person had moved on to another control", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      const elsewhere = document.createElement("button");
      document.body.append(elsewhere);
      tryAgain().focus();
      elsewhere.focus();

      await show(element, READY, 3);

      expect(recovered).not.toHaveBeenCalled();
      elsewhere.remove();
    });

    it("does not call recovered when the person took focus off Try again and left it nowhere", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().focus();
      tryAgain().blur();

      await show(element, READY, 3);

      expect(recovered).not.toHaveBeenCalled();
    });

    it("does not call recovered when Try again never had focus and no retry of its own was made", async () => {
      const { element, recovered } = await mountStatus(FAILED);

      await show(element, READY, 3);

      expect(recovered).not.toHaveBeenCalled();
    });

    it("does not call recovered when a retry recovers but the person moved focus elsewhere", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      const elsewhere = document.createElement("button");
      document.body.append(elsewhere);
      tryAgain().click();
      elsewhere.focus();
      await show(element, { ...LOADING, failed: true });

      await show(element, READY, 3);

      expect(recovered).not.toHaveBeenCalled();
      elsewhere.remove();
    });

    it("does not call recovered while Try again is still shown, however often it draws", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().focus();

      await show(element, FAILED, 0);
      await show(element, { ...FAILED, skipped: 1 }, 0);

      expect(recovered).not.toHaveBeenCalled();
    });

    it("calls recovered once, and not again for a later failure that goes without anyone on it", async () => {
      const { element, recovered } = await mountStatus(FAILED);
      tryAgain().focus();
      await show(element, READY, 3);

      await show(element, FAILED);
      await show(element, READY, 3);

      expect(recovered).toHaveBeenCalledOnce();
    });

    it("does not call recovered for a first load that was never a failure", async () => {
      const { element, recovered } = await mountStatus(LOADING);

      await show(element, READY, 3);

      expect(recovered).not.toHaveBeenCalled();
    });
  });

  it("is defined once however often it is asked", () => {
    expect(definePrivateElements().catalogueStatus).toBe(tags.catalogueStatus);
  });
});
