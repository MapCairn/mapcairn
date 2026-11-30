// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { button } from "../../ui/Button/Button.css";
import type { ExportSectionElement } from "./ExportSectionElement";
import { exportContent } from "./exportContent";

const tags = definePrivateElements();
const content = exportContent(new FakeMessageCatalogue());

interface ExportProperties {
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  readonly busy?: boolean;
  readonly disabled?: boolean;
  readonly failed?: boolean;
  readonly save?: () => void;
}

let made = 0;

async function mountExport(
  properties: ExportProperties = {},
): Promise<ExportSectionElement> {
  made += 1;
  const element = document.createElement(tags.export) as ExportSectionElement;
  element.headingId = `export-heading-${made}`;
  element.headingLevel = properties.headingLevel ?? 3;
  element.content = content;
  element.busy = properties.busy ?? false;
  element.disabled = properties.disabled ?? false;
  element.failed = properties.failed ?? false;
  if (properties.save) {
    element.save = properties.save;
  }
  return mountElement(element);
}

const saveButton = () => screen.getByRole("button", { name: "Save image" });

describe("the private export element", () => {
  afterEach(unmountElements);

  it("is a region named Save image, drawn in the light DOM, with its test id on the section", async () => {
    const element = await mountExport();

    const region = screen.getByRole("region", { name: "Save image" });
    expect(region).toBe(screen.getByTestId("sheet-section-export"));
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("names the region by a heading that script can focus but the tab key skips", async () => {
    const element = await mountExport();

    const heading = screen.getByRole("heading", {
      name: "Save image",
      level: 3,
    });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(element.heading).toBe(heading);
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("has no heading before it has drawn", () => {
    const undrawn = document.createElement(tags.export) as ExportSectionElement;

    expect(undrawn.heading).toBeNull();
  });

  it("draws the heading again at a new level when the parent changes it", async () => {
    const element = await mountExport({ headingLevel: 3 });

    element.headingLevel = 5;
    await element.updateComplete;

    expect(screen.getByRole("heading", { name: "Save image", level: 5 })).toBe(
      element.heading,
    );
    expect(
      screen.queryByRole("heading", { name: "Save image", level: 3 }),
    ).toBeNull();
  });

  it("says what it saves, and draws the words it was given", async () => {
    const element = await mountExport();

    expect(screen.getByTestId("sheet-section-export")).toHaveTextContent(
      content.description,
    );

    element.content = {
      title: "Stoor beeld",
      description: "Beskrywing",
      save: "Stoor",
      error: "Fout",
    };
    await element.updateComplete;

    expect(
      screen.getByRole("region", { name: "Stoor beeld" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stoor" })).toBeInTheDocument();
    expect(screen.getByText("Beskrywing")).toBeInTheDocument();
  });

  describe("the button", () => {
    it("is a secondary button with a download icon and its test id", async () => {
      await mountExport();

      const target = saveButton();
      expect(target.getAttribute("type")).toBe("button");
      expect(target.className).toBe(button({ variant: "secondary" }));
      expect(target).toBe(screen.getByTestId("save-image-button"));
      expect(target.querySelector("svg")).not.toBeNull();
      expect(target.hasAttribute("aria-busy")).toBe(false);
      expect(target.hasAttribute("aria-disabled")).toBe(false);
    });

    it("saves once for each click", async () => {
      const save = vi.fn();
      await mountExport({ save });

      saveButton().click();
      saveButton().click();

      expect(save).toHaveBeenCalledTimes(2);
    });

    it("does nothing on a click until the parent has set a callback", async () => {
      await mountExport();

      expect(() => saveButton().click()).not.toThrow();
    });

    it("calls the callback the parent has set last", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const element = await mountExport({ save: first });

      element.save = second;
      saveButton().click();

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledOnce();
    });

    it("is busy while the parent says so, and does not save", async () => {
      const save = vi.fn();
      const element = await mountExport({ save, busy: true });

      saveButton().click();
      expect(save).not.toHaveBeenCalled();
      expect(saveButton().getAttribute("aria-busy")).toBe("true");

      element.busy = false;
      await element.updateComplete;

      expect(saveButton().hasAttribute("aria-busy")).toBe(false);
      saveButton().click();
      expect(save).toHaveBeenCalledOnce();
    });

    it("is disabled while the parent says so, still focusable, and does not save", async () => {
      const save = vi.fn();
      const element = await mountExport({ save, disabled: true });

      saveButton().click();
      saveButton().focus();
      expect(save).not.toHaveBeenCalled();
      expect(saveButton().getAttribute("aria-disabled")).toBe("true");
      expect(document.activeElement).toBe(saveButton());

      element.disabled = false;
      await element.updateComplete;

      expect(saveButton().hasAttribute("aria-disabled")).toBe(false);
      saveButton().click();
      expect(save).toHaveBeenCalledOnce();
    });
  });

  describe("the failure note", () => {
    it("is absent until the parent says the last save failed", async () => {
      await mountExport();

      expect(screen.queryByTestId("export-error")).toBeNull();
    });

    it("shows the error words when it failed, and goes when it has not", async () => {
      const element = await mountExport({ failed: true });

      expect(screen.getByTestId("export-error")).toHaveTextContent(
        content.error,
      );

      element.failed = false;
      await element.updateComplete;

      expect(screen.queryByTestId("export-error")).toBeNull();
    });
  });
});
