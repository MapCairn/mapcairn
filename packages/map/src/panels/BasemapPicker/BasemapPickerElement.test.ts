// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BASEMAPS,
  type BasemapCatalogue,
  type BasemapDefinition,
  createBasemapCatalogue,
  DEFAULT_BASEMAP_BACKGROUND,
  FAKE_VECTOR_BASEMAP,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { BasemapPickerElement } from "./BasemapPickerElement";
import { basemapPickerContent } from "./basemapPickerContent";

const tags = definePrivateElements();
const messages = new FakeMessageCatalogue();

const PREVIEWED = BASEMAPS.map((basemap) => ({
  ...basemap,
  thumbnail: `/basemaps/${basemap.id}.jpg`,
}));
const BUILT_IN = createBasemapCatalogue(BASEMAPS);
const PREVIEWED_CATALOGUE = createBasemapCatalogue(PREVIEWED);

const { thumbnail: _thumbnail, ...withoutThumbnail } = FAKE_VECTOR_BASEMAP;
const PLAIN: BasemapDefinition = {
  ...withoutThumbnail,
  id: "fake-plain",
  name: "Fake plain",
};

interface PickerOptions {
  readonly catalogue?: BasemapCatalogue;
  readonly value?: string;
  readonly unavailable?: readonly string[];
  readonly choose?: (id: string) => void;
  readonly keep?: (id: string) => void;
  readonly retry?: () => void;
  readonly projection?: "flat" | "globe";
  readonly setProjection?: (projection: "flat" | "globe") => void;
  /** Whether the Map style row is open. Open by default, so the tiles can be read. */
  readonly open?: boolean;
}

function makePicker(options: PickerOptions = {}): BasemapPickerElement {
  const element = document.createElement(tags.basemap) as BasemapPickerElement;
  element.groupName = "basemap-group";
  element.headingId = "map-style";
  element.open = options.open ?? true;
  element.content = basemapPickerContent(
    messages,
    options.catalogue ?? BUILT_IN,
    options.value ?? "positron",
    new Set(options.unavailable ?? []),
  );
  if (options.choose) {
    element.choose = options.choose;
  }
  if (options.keep) {
    element.keep = options.keep;
  }
  if (options.retry) {
    element.retry = options.retry;
  }
  element.projection = options.projection ?? "flat";
  if (options.setProjection) {
    element.setProjection = options.setProjection;
  }
  return element;
}

const mountPicker = (options: PickerOptions = {}) =>
  mountElement(makePicker(options));

const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
/** The radios of the basemap tiles, not those of the Map shape control. */
const tileRadios = () =>
  within(screen.getByRole("radiogroup", { name: "Basemap" })).getAllByRole(
    "radio",
  );
const tile = (id: string) => screen.getByTestId(`basemap-option-${id}`);

describe("the private basemap picker element", () => {
  afterEach(unmountElements);

  it("is a radio group named Basemap with one radio per basemap, drawn in the light DOM", async () => {
    const element = await mountPicker();

    const group = screen.getByRole("radiogroup", { name: "Basemap" });
    expect(group).toBe(screen.getByTestId("basemap-picker"));
    expect(element.contains(group)).toBe(true);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
    expect(
      within(group)
        .getAllByRole("radio")
        .map((item) => item.getAttribute("value")),
    ).toEqual(BASEMAPS.map((basemap) => basemap.id));
  });

  it("names each radio by its visible basemap name, in one native group", async () => {
    await mountPicker();

    for (const basemap of BASEMAPS) {
      const name = messages.t(
        basemap.name as Parameters<typeof messages.t>[0],
        {},
      );
      expect(radio(name)).toBeInTheDocument();
    }
    const names = new Set(
      tileRadios().map((item) => item.getAttribute("name")),
    );
    expect(names).toEqual(new Set(["basemap-group"]));
  });

  it("checks only the selected basemap and shows the selection with a badge", async () => {
    await mountPicker({ value: "liberty" });

    expect(radio("Liberty")).toBeChecked();
    expect(
      tileRadios().filter((item) => (item as HTMLInputElement).checked),
    ).toHaveLength(1);
    expect(screen.getByTestId("basemap-selected-liberty")).toBeInTheDocument();
    expect(screen.queryByTestId("basemap-selected-positron")).toBeNull();
    expect(
      screen
        .getByTestId("basemap-selected-liberty")
        .querySelector("svg")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
  });

  it("draws again, with the new selection, when the content changes", async () => {
    const element = await mountPicker({ value: "liberty" });

    element.content = basemapPickerContent(
      messages,
      BUILT_IN,
      "osm",
      new Set(),
    );
    await element.updateComplete;

    expect(radio("Streets")).toBeChecked();
    expect(radio("Liberty")).not.toBeChecked();
    expect(screen.queryByTestId("basemap-selected-liberty")).toBeNull();
  });

  it("reports the id of another tile that is chosen, once, and not as a keep", async () => {
    const choose = vi.fn();
    const keep = vi.fn();
    await mountPicker({ choose, keep });

    radio("Streets").click();

    expect(choose).toHaveBeenCalledExactlyOnceWith("osm");
    expect(keep).not.toHaveBeenCalled();
  });

  it("reports a keep, and no choice, when the tile already shown is pressed", async () => {
    const choose = vi.fn();
    const keep = vi.fn();
    await mountPicker({ choose, keep });

    radio("Positron").click();

    expect(keep).toHaveBeenCalledExactlyOnceWith("positron");
    expect(choose).not.toHaveBeenCalled();
  });

  it("does nothing on a press when the parent has set no callback", async () => {
    await mountPicker();

    expect(() => {
      radio("Streets").click();
      radio("Positron").click();
    }).not.toThrow();
  });

  it("keeps showing the selection the parent gave when the parent does not follow a press", async () => {
    await mountPicker({ choose: vi.fn() });

    radio("Streets").click();
    await Promise.resolve();

    expect(radio("Positron")).toBeChecked();
    expect(radio("Streets")).not.toBeChecked();
  });

  describe("map shape", () => {
    const shape = () => screen.getByRole("radiogroup", { name: "Map shape" });
    const shapeOption = (value: string) =>
      screen.getByTestId(`projection-option-${value}`);

    it("is a radio group of Flat and Globe after the basemap tiles, in the same element", async () => {
      const element = await mountPicker();

      expect(
        within(shape())
          .getAllByRole("radio")
          .map((item) => item.textContent),
      ).toEqual(["Flat", "Globe"]);
      expect(element.contains(shape())).toBe(true);
      const groups = [...element.querySelectorAll('[role="radiogroup"]')];
      expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
        "Basemap",
        "Map shape",
      ]);
      expect(screen.getByTestId("projection-option")).toBe(shape());
    });

    it("shows the shape the parent says is chosen, and follows it", async () => {
      const element = await mountPicker({ projection: "globe" });
      expect(shapeOption("globe")).toHaveAttribute("aria-checked", "true");

      element.projection = "flat";
      await element.updateComplete;

      expect(shapeOption("flat")).toHaveAttribute("aria-checked", "true");
      expect(shapeOption("globe")).toHaveAttribute("aria-checked", "false");
    });

    it("tells the parent which shape was picked, and nothing about the basemap", async () => {
      const setProjection = vi.fn();
      const choose = vi.fn();
      await mountPicker({ setProjection, choose });

      shapeOption("globe").click();

      expect(setProjection).toHaveBeenCalledExactlyOnceWith("globe");
      expect(choose).not.toHaveBeenCalled();
    });

    it("says nothing when the shape already chosen is picked again, or when no callback is set", async () => {
      const setProjection = vi.fn();
      await mountPicker({ setProjection });
      shapeOption("flat").click();
      expect(setProjection).not.toHaveBeenCalled();

      unmountElements();
      await mountPicker();
      expect(() => shapeOption("globe").click()).not.toThrow();
    });
  });

  describe("the Map style row", () => {
    const row = (element: Element) =>
      element.querySelector("details") as HTMLDetailsElement;
    const summary = (element: Element) =>
      element.querySelector("summary") as HTMLElement;

    /** Presses the summary and waits for the toggle event the browser fires after it. */
    async function press(element: BasemapPickerElement): Promise<void> {
      const toggled = new Promise((resolve) =>
        row(element).addEventListener("toggle", resolve, { once: true }),
      );
      summary(element).click();
      await toggled;
      await element.updateComplete;
    }

    it("is one collapsed row until it is opened, and names the basemap shown, not the shape", async () => {
      const element = await mountPicker({ open: false, value: "liberty" });

      expect(row(element).open).toBe(false);
      expect(summary(element)).toHaveTextContent("Map style");
      expect(summary(element)).toHaveTextContent("Liberty");
      expect(summary(element)).not.toHaveTextContent("Flat");
      expect(summary(element).id).toBe("map-style");
      expect(screen.getByTestId("sheet-section-basemap")).toBeInTheDocument();
    });

    it("keeps the tiles in the page while collapsed, so they keep their state, and the shape control out of the disclosure", async () => {
      const element = await mountPicker({ open: false });

      const group = screen.getByTestId("basemap-picker");
      expect(row(element).contains(group)).toBe(true);
      expect(
        row(element).contains(screen.getByTestId("projection-option")),
      ).toBe(false);
      expect(
        screen.getByRole("radiogroup", { name: "Map shape" }),
      ).toBeVisible();
      await press(element);
      expect(screen.getByTestId("basemap-picker")).toBe(group);
    });

    it("follows the basemap shown in its summary", async () => {
      const element = await mountPicker({ open: false, value: "liberty" });

      element.content = basemapPickerContent(
        messages,
        BUILT_IN,
        "positron",
        new Set(),
      );
      await element.updateComplete;

      expect(summary(element)).toHaveTextContent("Positron");
    });

    it("opens when pressed and stays as the person left it when the content draws again, open or closed", async () => {
      const element = await mountPicker({ open: false });

      await press(element);
      expect(row(element).open).toBe(true);
      element.content = basemapPickerContent(
        messages,
        BUILT_IN,
        "liberty",
        new Set(),
      );
      await element.updateComplete;
      expect(row(element).open).toBe(true);

      await press(element);
      element.content = basemapPickerContent(
        messages,
        BUILT_IN,
        "positron",
        new Set(),
      );
      await element.updateComplete;
      expect(row(element).open).toBe(false);
    });

    it("is not shut by a draw that comes before the browser reports the row opened", async () => {
      const element = await mountPicker({ open: false });

      // The browser reports a toggle in a task of its own, after this draw.
      row(element).open = true;
      element.content = basemapPickerContent(
        messages,
        BUILT_IN,
        "liberty",
        new Set(),
      );
      await element.updateComplete;

      expect(row(element).open).toBe(true);
    });

    it("is not held open by a failing basemap: it closes when pressed, and the note and Try again stay in view", async () => {
      const element = await mountPicker({ unavailable: ["osm"] });

      await press(element);

      expect(row(element).open).toBe(false);
      expect(
        row(element).contains(
          screen.getByRole("button", { name: "Try again" }),
        ),
      ).toBe(false);
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
      const outside = screen
        .getAllByText("Not available right now")
        .filter((note) => !row(element).contains(note));
      expect(outside).toHaveLength(1);
      expect(outside[0]).toBeVisible();
    });

    it("moves focus to the summary, not to a hidden radio, when Try again is pressed while the row is closed", async () => {
      const retry = vi.fn();
      const element = await mountPicker({
        open: false,
        unavailable: ["osm"],
        retry,
      });

      screen.getByRole("button", { name: "Try again" }).click();

      expect(retry).toHaveBeenCalledOnce();
      expect(summary(element)).toHaveFocus();
    });
  });

  describe("previews", () => {
    it("gives each preview an empty alt, intrinsic size, lazy loading and no style", async () => {
      await mountPicker({ catalogue: PREVIEWED_CATALOGUE });

      for (const basemap of PREVIEWED) {
        const image = tile(basemap.id).querySelector("img");
        expect(image).not.toBeNull();
        expect(image?.getAttribute("alt")).toBe("");
        expect(image?.getAttribute("src")).toBe(basemap.thumbnail);
        expect(image?.getAttribute("width")).toBe("160");
        expect(image?.getAttribute("height")).toBe("120");
        expect(image?.getAttribute("loading")).toBe("lazy");
        expect(image?.getAttribute("decoding")).toBe("async");
        expect(image?.hasAttribute("style")).toBe(false);
        expect(screen.queryByTestId(`basemap-swatch-${basemap.id}`)).toBeNull();
      }
    });

    it("draws a swatch and requests no image for a basemap with no preview", async () => {
      const element = await mountPicker();

      expect(element.querySelectorAll("img")).toHaveLength(0);
      for (const basemap of BASEMAPS) {
        expect(
          screen.getByTestId(`basemap-swatch-${basemap.id}`),
        ).toBeInTheDocument();
      }
    });

    it("removes a preview that fails to load for its swatch, and keeps the tile, name and radio", async () => {
      await mountPicker({ catalogue: PREVIEWED_CATALOGUE });
      const failing = tile("osm").querySelector("img") as HTMLImageElement;

      failing.dispatchEvent(new Event("error"));
      await Promise.resolve();
      await Promise.resolve();

      expect(tile("osm").querySelector("img")).toBeNull();
      expect(screen.getByTestId("basemap-swatch-osm")).toBeInTheDocument();
      expect(within(tile("osm")).getByText("Streets")).toBeVisible();
      expect(radio("Streets")).toBeInTheDocument();
      expect(tile("positron").querySelector("img")).not.toBeNull();
      expect(screen.queryByTestId("basemap-swatch-positron")).toBeNull();
    });

    it("keeps the badge on a selected tile whose preview failed", async () => {
      const element = await mountPicker({
        catalogue: PREVIEWED_CATALOGUE,
        value: "osm",
      });

      (tile("osm").querySelector("img") as HTMLImageElement).dispatchEvent(
        new Event("error"),
      );
      await element.updateComplete;

      expect(screen.getByTestId("basemap-selected-osm")).toBeInTheDocument();
      expect(screen.getByTestId("basemap-swatch-osm")).toBeInTheDocument();
    });

    it("tries a preview again when the basemap is given a new address", async () => {
      const element = await mountPicker({ catalogue: PREVIEWED_CATALOGUE });
      (tile("osm").querySelector("img") as HTMLImageElement).dispatchEvent(
        new Event("error"),
      );
      await element.updateComplete;

      element.content = basemapPickerContent(
        messages,
        createBasemapCatalogue(
          PREVIEWED.map((basemap) =>
            basemap.id === "osm"
              ? { ...basemap, thumbnail: "/basemaps/osm-2.jpg" }
              : basemap,
          ),
        ),
        "positron",
        new Set(),
      );
      await element.updateComplete;

      expect(tile("osm").querySelector("img")?.getAttribute("src")).toBe(
        "/basemaps/osm-2.jpg",
      );
    });
  });

  describe("swatches", () => {
    const colourOf = (id: string) =>
      screen
        .getByTestId(`basemap-swatch-${id}`)
        .style.getPropertyValue("--basemap-swatch");

    it("paints a basemap's own colour, and the light default's land colour on one without", async () => {
      await mountPicker({
        catalogue: createBasemapCatalogue([
          { ...PLAIN, id: "swatched", swatch: "#22262c" },
          PLAIN,
        ]),
        value: "swatched",
      });

      expect(colourOf("swatched")).toBe("#22262c");
      expect(colourOf("fake-plain")).toBe(DEFAULT_BASEMAP_BACKGROUND);
    });

    it("paints the new colour when the content changes", async () => {
      const element = await mountPicker({
        catalogue: createBasemapCatalogue([{ ...PLAIN, swatch: "#111111" }]),
      });

      element.content = basemapPickerContent(
        messages,
        createBasemapCatalogue([{ ...PLAIN, swatch: "#222222" }]),
        "fake-plain",
        new Set(),
      );
      await element.updateComplete;

      expect(colourOf("fake-plain")).toBe("#222222");
    });

    it("never writes the colour as a style attribute binding on the host", async () => {
      const element = await mountPicker();

      expect(element.hasAttribute("style")).toBe(false);
    });
  });

  describe("unavailable basemaps", () => {
    const streets = () => screen.getByRole("radio", { name: /^Streets/ });

    it("disables the radio of an unavailable basemap and says why inside its label", async () => {
      await mountPicker({ unavailable: ["osm"] });

      expect(streets()).toBeDisabled();
      expect(streets()).toHaveAccessibleName("Streets Not available right now");
      expect(
        within(tile("osm")).getByText("Not available right now"),
      ).toBeVisible();
      expect(
        screen
          .getAllByRole("radio")
          .filter((item) => item.hasAttribute("disabled")),
      ).toEqual([streets()]);
      // Once on the tile, and once outside the row with Try again.
      expect(screen.getAllByText("Not available right now")).toHaveLength(2);
    });

    it("keeps the selected basemap enabled, so the group stays reachable, and still says it is unavailable", async () => {
      await mountPicker({ value: "osm", unavailable: ["osm"] });

      expect(streets()).toBeChecked();
      expect(streets()).not.toBeDisabled();
      expect(
        within(tile("osm")).getByText("Not available right now"),
      ).toBeVisible();
    });

    it("offers no Try again, and no note, while every basemap is available", async () => {
      await mountPicker();

      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.queryByText("Not available right now")).toBeNull();
    });

    it("puts Try again under the radio group, outside it, while a basemap is marked", async () => {
      await mountPicker({ unavailable: ["osm"] });

      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
      expect(
        within(screen.getByTestId("basemap-picker")).queryByRole("button"),
      ).toBeNull();
      expect(screen.getByTestId("basemap-try-again").getAttribute("type")).toBe(
        "button",
      );
    });

    it("calls retry on Try again and then moves focus to the chosen radio", async () => {
      const order: string[] = [];
      const retry = vi.fn(() => {
        order.push(
          `retry:${document.activeElement === screen.getByTestId("basemap-try-again")}`,
        );
      });
      await mountPicker({
        value: "liberty",
        unavailable: ["osm", "positron"],
        retry,
      });
      const again = screen.getByRole("button", { name: "Try again" });
      again.focus();

      again.click();

      expect(retry).toHaveBeenCalledOnce();
      expect(order).toEqual(["retry:true"]);
      expect(radio("Liberty")).toHaveFocus();
    });

    it("moves focus to the chosen radio even when the parent has set no retry", async () => {
      await mountPicker({ value: "liberty", unavailable: ["osm"] });

      screen.getByRole("button", { name: "Try again" }).click();

      expect(radio("Liberty")).toHaveFocus();
    });

    it("follows marks that are cleared, taking the button and notes away", async () => {
      const element = await mountPicker({ unavailable: ["osm"] });

      element.content = basemapPickerContent(
        messages,
        BUILT_IN,
        "positron",
        new Set(),
      );
      await element.updateComplete;

      expect(streets()).not.toBeDisabled();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.queryByText("Not available right now")).toBeNull();
    });
  });

  describe("keyboard", () => {
    it("has one tab stop for the group: the checked radio, the other radios being in the same native group", async () => {
      await mountPicker({ value: "liberty" });

      const radios = tileRadios() as HTMLInputElement[];
      expect(new Set(radios.map((item) => item.name)).size).toBe(1);
      expect(radios.filter((item) => item.checked)).toEqual([radio("Liberty")]);
    });

    it("reports once, as a choice, when the click an arrow key makes selects the next radio", async () => {
      const choose = vi.fn();
      await mountPicker({ choose });
      const next = radio("Liberty");
      next.focus();

      next.click();

      expect(choose).toHaveBeenCalledExactlyOnceWith("liberty");
    });
  });

  it("looks the words up in the content, in another language", async () => {
    const afrikaans = new FakeMessageCatalogue({
      overrides: {
        "panels.basemap.groupLabel": "Kaart",
        "panels.basemap.unavailable": "Nie nou beskikbaar nie",
        "panels.basemap.tryAgain": "Probeer weer",
      },
    });
    const element = makePicker({ unavailable: ["osm"] });
    element.content = basemapPickerContent(
      afrikaans,
      BUILT_IN,
      "positron",
      new Set(["osm"]),
    );
    await mountElement(element);

    expect(screen.getByRole("radiogroup", { name: "Kaart" })).toBeVisible();
    expect(screen.getAllByText("Nie nou beskikbaar nie")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Probeer weer" })).toBeVisible();
  });

  it("is defined once however often it is asked", () => {
    expect(definePrivateElements().basemap).toBe(tags.basemap);
  });
});
