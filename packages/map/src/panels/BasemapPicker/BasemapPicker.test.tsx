// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BASEMAPS,
  type BasemapCatalogue,
  createBasemapCatalogue,
  createFakeServices,
  FAKE_RASTER_BASEMAP,
  FAKE_VECTOR_BASEMAP,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import {
  actAndDraw as act,
  drawElementsWithEvents,
  drawPendingElements,
} from "../../reactElementTestHarness";
import {
  type BasemapAvailability,
  ServicesProvider,
  useBasemapAvailability,
} from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { BasemapPart } from "../SheetContent/sheetPartHarness";
import type { BasemapPartProps } from "./basemapPart";

drawElementsWithEvents();

const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
const polite = () => screen.getByTestId("live-region-polite").textContent;

interface Setup {
  readonly props?: Partial<BasemapPartProps>;
  readonly catalogue?: BasemapCatalogue;
  readonly messages?: FakeMessageCatalogue;
}

/** Renders the picker beside a consumer that stays mounted, to mark basemaps. */
function setup({ props = {}, catalogue, messages }: Setup = {}) {
  const onChange = vi.fn();
  const services = createFakeServices({
    basemaps: catalogue,
    ...(messages ? { messages } : {}),
  });
  let availability: BasemapAvailability | null = null;
  function Marks() {
    availability = useBasemapAvailability();
    return null;
  }
  const tree = (next: Partial<BasemapPartProps> = props) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider messages={services.messages}>
        <Marks />
        <BasemapPart value="positron" onChange={onChange} {...next} />
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree());
  drawPendingElements();
  const marks = () => availability as unknown as BasemapAvailability;
  return {
    ...view,
    onChange,
    services,
    marks,
    rerenderWith: (next: Partial<BasemapPartProps>) => {
      view.rerender(tree(next));
      drawPendingElements();
    },
  };
}

describe("BasemapPicker", () => {
  it("is a radio group named Basemap with one radio per built-in basemap", () => {
    setup();

    const group = screen.getByRole("radiogroup", { name: "Basemap" });
    expect(group).toBe(screen.getByTestId("basemap-picker"));
    expect(
      within(group)
        .getAllByRole("radio")
        .map((item) => item.getAttribute("value")),
    ).toEqual(BASEMAPS.map((basemap) => basemap.id));
  });

  it("puts every radio in one native group of its own, so the browser handles the arrow keys", () => {
    setup();
    const first = new Set(
      screen.getAllByRole("radio").map((item) => item.getAttribute("name")),
    );
    cleanup();
    setup();
    const second = new Set(
      screen.getAllByRole("radio").map((item) => item.getAttribute("name")),
    );

    expect(first.size).toBe(1);
    expect([...first][0]).toBeTruthy();
    expect(second.size).toBe(1);
    expect(first).not.toEqual(second);
  });

  it("checks the basemap it is given, and shows the default for an unknown or retired id", () => {
    const { rerenderWith } = setup({ props: { value: "liberty" } });
    expect(radio("Liberty")).toBeChecked();

    rerenderWith({ value: "nowhere" });
    expect(radio("Bright")).toBeChecked();
    rerenderWith({ value: "auto" });
    expect(radio("Bright")).toBeChecked();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });

  it("calls onChange with the id when another tile is chosen, and announces it politely", () => {
    const { onChange } = setup();

    fireEvent.click(radio("Streets"));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("osm");
    expect(polite()).toBe("Basemap changed to Streets");
  });

  it("asks the catalogue for the announcement with the basemap's name", () => {
    const { services } = setup();

    fireEvent.click(radio("Streets"));

    expect(services.fakes.messages.calls).toContainEqual({
      key: "announce.basemapChanged",
      params: { name: "Streets" },
    });
  });

  it("calls onChange when the tile already shown is pressed, so a host can keep it, and announces nothing", () => {
    const { onChange } = setup();

    fireEvent.click(radio("Positron"));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("positron");
    expect(polite()).toBe("");
  });

  it("shows the selection the host gave when the host does not follow a choice", async () => {
    setup();

    fireEvent.click(radio("Streets"));
    await act(async () => {});

    expect(radio("Positron")).toBeChecked();
    expect(radio("Streets")).not.toBeChecked();
  });

  it("follows the host when it changes the chosen basemap", () => {
    const { rerenderWith } = setup();

    rerenderWith({ value: "osm" });

    expect(radio("Streets")).toBeChecked();
    expect(radio("Positron")).not.toBeChecked();
  });

  it("offers the host's basemaps in its order, and chooses one by its id", () => {
    const catalogue = createBasemapCatalogue([
      FAKE_VECTOR_BASEMAP,
      FAKE_RASTER_BASEMAP,
    ]);
    const { onChange } = setup({
      catalogue,
      props: { value: "liberty" },
    });

    expect(
      screen.getAllByRole("radio").map((item) => item.getAttribute("value")),
    ).toEqual(["fake-vector", "fake-raster"]);
    expect(screen.getByRole("radio", { name: "Fake vector" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Fake raster" }));
    expect(onChange).toHaveBeenCalledWith("fake-raster");
  });

  it("looks a keyed name up in the catalogue, in the tile and the announcement", () => {
    const { onChange } = setup({
      catalogue: createBasemapCatalogue([
        { ...FAKE_RASTER_BASEMAP, id: "keyed", name: "basemap.dark.name" },
        FAKE_VECTOR_BASEMAP,
      ]),
      messages: new FakeMessageCatalogue({
        overrides: { "basemap.dark.name": "Donker" },
      }),
      props: { value: "fake-vector" },
    });

    fireEvent.click(radio("Donker"));

    expect(onChange).toHaveBeenCalledWith("keyed");
    expect(polite()).toBe("Basemap changed to Donker");
  });

  it("speaks the catalogue's language, and again when it changes", () => {
    const withGroupLabel = (label: string) =>
      createFakeServices({
        messages: new FakeMessageCatalogue({
          overrides: { "panels.basemap.groupLabel": label },
        }),
      });
    const tree = (label: string) => (
      <ServicesProvider services={withGroupLabel(label)}>
        <LiveRegionProvider>
          <BasemapPart value="positron" onChange={vi.fn()} />
        </LiveRegionProvider>
      </ServicesProvider>
    );
    const view = render(tree("Kaart"));
    drawPendingElements();
    expect(screen.getByRole("radiogroup", { name: "Kaart" })).toBeVisible();

    view.rerender(tree("Map"));
    drawPendingElements();

    expect(screen.getByRole("radiogroup", { name: "Map" })).toBeVisible();
    expect(screen.queryByRole("radiogroup", { name: "Kaart" })).toBeNull();
  });

  describe("availability", () => {
    const streets = () => screen.getByRole("radio", { name: /^Streets/ });

    it("disables the tile of a basemap the host marks, and says why in its name", () => {
      const { marks } = setup();

      act(() => marks().markUnavailable("osm"));

      expect(streets()).toBeDisabled();
      expect(streets()).toHaveAccessibleName("Streets Not available right now");
      expect(radio("Bright")).not.toBeDisabled();
    });

    it("keeps the chosen basemap enabled even when it is marked", () => {
      const { marks } = setup({ props: { value: "osm" } });

      act(() => marks().markUnavailable("osm"));

      expect(streets()).toBeChecked();
      expect(streets()).not.toBeDisabled();
    });

    it("offers no Try again until a basemap is marked, and not after the mark is cleared elsewhere", () => {
      const { marks } = setup();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

      act(() => marks().markUnavailable("osm"));
      expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();

      act(() => marks().clear("osm"));
      expect(streets()).not.toBeDisabled();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });

    it("clears every mark on Try again and moves focus to the chosen radio", () => {
      const { marks } = setup({ props: { value: "liberty" } });
      act(() => {
        marks().markUnavailable("osm");
        marks().markUnavailable("positron");
      });
      const again = screen.getByRole("button", { name: "Try again" });
      again.focus();

      fireEvent.click(again);

      expect(marks().unavailable.size).toBe(0);
      expect(streets()).not.toBeDisabled();
      expect(screen.queryByText("Not available right now")).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(radio("Liberty")).toHaveFocus();
    });

    it("does not clear a mark when a disabled tile is pressed", () => {
      const { marks, onChange } = setup();
      act(() => marks().markUnavailable("osm"));

      fireEvent.click(streets());

      expect(onChange).not.toHaveBeenCalled();
      expect(marks().unavailable.has("osm")).toBe(true);
    });
  });

  describe("drawing", () => {
    function renderedTag() {
      const loaded = privateElements.state();
      return loaded.status === "ready" ? loaded.value.basemap : "";
    }

    it("does not draw the element again when it renders with equal inputs, and does when an input changes", () => {
      const prototype = customElements.get(renderedTag())?.prototype as {
        render: () => unknown;
      };
      const drawing = vi.spyOn(prototype, "render");
      const { rerenderWith } = setup();
      const drawn = drawing.mock.calls.length;

      rerenderWith({ value: "positron" });
      rerenderWith({ value: "positron" });

      expect(drawing.mock.calls.length).toBe(drawn);
      rerenderWith({ value: "liberty" });
      expect(drawing.mock.calls.length).toBeGreaterThan(drawn);
      drawing.mockRestore();
    });

    it("draws nothing until the private elements have arrived, then draws", () => {
      const state = vi
        .spyOn(privateElements, "state")
        .mockReturnValue({ status: "loading" });
      const { rerenderWith } = setup();

      expect(screen.queryByRole("radiogroup")).toBeNull();

      state.mockRestore();
      rerenderWith({ value: "positron" });

      expect(screen.getByRole("radiogroup", { name: "Basemap" })).toBeVisible();
    });
  });
});

describe("BasemapPicker message catalogue", () => {
  it("asks for the group name by key", () => {
    const { services } = setup();

    expect(services.fakes.messages.calls).toContainEqual({
      key: "panels.basemap.groupLabel",
      params: {},
    });
  });
});
