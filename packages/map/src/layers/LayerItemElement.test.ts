// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type DateTimeControlDefinition,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import { elementHost } from "../panels/Section/Section.css";
import { nativeInput } from "../ui/NativeInput/NativeInput.css";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import type { LayerItemElement } from "./LayerItemElement";
import * as styles from "./Layers.css";
import { type LayerItemView, layerItemView } from "./layerItemView";
import type { DataLayerState } from "./layerTypes";

const tags = definePrivateElements();
const NOW = Date.UTC(2026, 10, 9, 12);
const messages = new FakeMessageCatalogue();

function layerOf(
  definition: LayerDefinition,
  more: Partial<DataLayerState> = {},
): DataLayerState {
  const features = more.features ?? [];
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
    ...more,
  };
}

function viewOf(
  layer: DataLayerState,
  more: { online?: boolean; showAll?: boolean; expanded?: boolean } = {},
): LayerItemView {
  return layerItemView({
    layer,
    messages,
    online: more.online ?? true,
    formatters: createFormatterRegistry(),
    now: NOW,
    showAll: more.showAll ?? false,
    expanded: more.expanded ?? false,
  });
}

function callbacks() {
  return {
    setEnabled: vi.fn(),
    retry: vi.fn(),
    setControl: vi.fn(),
    changeDay: vi.fn(),
    setSort: vi.fn(),
    show: vi.fn(),
    showAll: vi.fn(),
    save: vi.fn(),
    setExpanded: vi.fn(),
  };
}

async function mountItem(
  layer: DataLayerState,
  properties: {
    idPrefix?: string;
    direction?: "ltr" | "rtl";
    outcome?: string | null;
  } = {},
) {
  const element = document.createElement(tags.layerItem) as LayerItemElement;
  const calls = callbacks();
  element.view = viewOf(layer);
  element.idPrefix = properties.idPrefix ?? ":r1:";
  element.direction = properties.direction ?? "ltr";
  element.outcome = properties.outcome ?? null;
  Object.assign(element, calls);
  await mountElement(element);
  return { element, calls };
}

/** Hands the element a new view and waits for it, and for the controls it draws, to draw. */
async function show(
  element: LayerItemElement,
  layer: DataLayerState,
  more: { online?: boolean; showAll?: boolean; expanded?: boolean } = {},
) {
  element.view = viewOf(layer, more);
  await element.updateComplete;
}

const enableSwitch = (element: LayerItemElement) =>
  within(element).getByRole("switch", {
    name: "Sample points",
  }) as HTMLInputElement;

const sorted = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    samplePoint(`p${index}`, { value: index }),
  );

describe("the private layer item element", () => {
  afterEach(unmountElements);

  it("draws nothing before it is handed a view", async () => {
    const element = document.createElement(tags.layerItem) as LayerItemElement;
    await mountElement(element);

    expect(element.childElementCount).toBe(0);
    expect(element.shadowRoot).toBeNull();
  });

  describe("the switch", () => {
    it("is named and described by the layer, with no test id of its own", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, { enabled: false }),
      );

      const input = enableSwitch(element);
      expect(input).toHaveAccessibleDescription("Points from a sample feed.");
      expect(input.checked).toBe(false);
      expect(input.hasAttribute("data-testid")).toBe(false);
      expect(element.querySelector(`.${styles.details}`)).toBeNull();
    });

    it("draws the layer on, and again off", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_FEED_LAYER));
      expect(enableSwitch(element).checked).toBe(true);

      await show(element, layerOf(SAMPLE_FEED_LAYER, { enabled: false }));

      expect(enableSwitch(element).checked).toBe(false);
    });

    it("asks the parent for the state a person chose", async () => {
      const { element, calls } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, { enabled: false }),
      );

      enableSwitch(element).click();

      expect(calls.setEnabled).toHaveBeenCalledExactlyOnceWith(true);
    });

    it("is the same switch, with focus on it, while the layer turns on and the controls arrive", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, { enabled: false }),
      );
      const before = enableSwitch(element);
      before.focus();

      await show(element, layerOf(SAMPLE_FEED_LAYER));

      expect(enableSwitch(element)).toBe(before);
      expect(document.activeElement).toBe(before);
      expect(element.querySelector(`.${styles.details}`)).not.toBeNull();
    });

    it("is not given the ids of a control, so two layers on a page do not share one", async () => {
      const first = await mountItem(layerOf(SAMPLE_FEED_LAYER), {
        idPrefix: ":a:",
      });
      const second = await mountItem(layerOf(SAMPLE_FEED_LAYER), {
        idPrefix: ":b:",
      });

      expect(enableSwitch(first.element).id).toBe(":a:-enabled");
      expect(enableSwitch(second.element).id).toBe(":b:-enabled");
    });
  });

  describe("the status line", () => {
    it("says nothing for a layer that has not reported", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_FEED_LAYER));

      expect(
        element.querySelector('[data-testid="layer-status-sample-points"]'),
      ).toBeNull();
    });

    it("draws plain words in a paragraph", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, { status: { kind: "loading" } }),
      );

      const status = within(element).getByTestId("layer-status-sample-points");
      expect(status.localName).toBe("p");
      expect(status.className).toBe(styles.status);
      expect(status).toHaveTextContent("Loading");
      expect(status.querySelector("svg")).toBeNull();
    });

    it("draws the waiting words beside an hourglass, with no way to retry", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_TILE_LAYER, { status: { kind: "tiles-slow" } }),
      );

      const status = within(element).getByTestId("layer-status-sample-imagery");
      expect(
        status.querySelector(`.${styles.statusWaiting} svg`),
      ).not.toBeNull();
      expect(within(element).queryByRole("button")).toBeNull();
    });

    it.each([["tiles-unavailable"], ["tiles-format"]] as const)(
      "draws a %s problem in the danger colour beside a warning, with no way to retry",
      async (kind) => {
        const { element } = await mountItem(
          layerOf(SAMPLE_TILE_LAYER, {
            status: { kind },
            controls: { date: "2026-11-08", opacity: "0.8" },
          }),
        );

        const status = within(element).getByTestId(
          "layer-status-sample-imagery",
        );
        expect(
          status.querySelector(`.${styles.statusError} svg`),
        ).not.toBeNull();
        expect(within(status).queryByRole("button")).toBeNull();
      },
    );

    it("draws a failure with Try again, which asks the parent to try again", async () => {
      const { element, calls } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, {
          status: { kind: "error", error: "network" },
        }),
      );

      const status = within(element).getByTestId("layer-status-sample-points");
      expect(status.localName).toBe("div");
      expect(status.querySelector(`.${styles.statusError} svg`)).not.toBeNull();
      const retry = within(status).getByRole("button", { name: "Try again" });
      expect(retry).toBe(
        within(element).getByTestId("layer-retry-sample-points"),
      );

      retry.click();

      expect(calls.retry).toHaveBeenCalledOnce();
    });

    it("takes the status away when the layer reports ready, and writes the new one", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, {
          status: { kind: "error", error: "network" },
        }),
      );

      await show(
        element,
        layerOf(SAMPLE_FEED_LAYER, { status: { kind: "loading" } }),
      );

      expect(
        within(element).queryByRole("button", { name: "Try again" }),
      ).toBeNull();
      expect(
        within(element).getByTestId("layer-status-sample-points"),
      ).toHaveTextContent("Loading");
    });
  });

  describe("the controls", () => {
    it("draws a segmented control in a wrapper that carries the test id, and reports the choice", async () => {
      const { element, calls } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, {
          controls: { window: "day", small: "false" },
        }),
      );

      const wrapper = within(element).getByTestId(
        "layer-control-sample-points-window",
      );
      const group = within(wrapper).getByRole("radiogroup", { name: "Period" });
      expect(within(group).getByRole("radio", { name: "Day" })).toHaveAttribute(
        "aria-checked",
        "true",
      );

      within(group).getByRole("radio", { name: "Hour" }).click();

      expect(calls.setControl).toHaveBeenCalledExactlyOnceWith(
        "window",
        "hour",
      );
    });

    it("gives a segmented control the page's reading direction, the sort control too", async () => {
      const features = sorted(2);
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, {
          controls: { window: "day", small: "false" },
          features,
          sorted: features,
          sortId: "newest",
        }),
        { direction: "rtl" },
      );

      const groups = within(element).getAllByRole("radiogroup");
      expect(groups).toHaveLength(2);
      for (const group of groups) {
        expect(group).toHaveAttribute("dir", "rtl");
      }
    });

    it("draws a disabled segmented control that reports nothing", async () => {
      const definition: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        controls: [
          {
            kind: "segmented",
            id: "window",
            label: "Period",
            options: [
              { value: "hour", label: "Hour" },
              { value: "day", label: "Day" },
            ],
            default: "day",
            enabledWhen: { control: "other", in: ["yes"] },
          },
        ],
      };
      const { element, calls } = await mountItem(
        layerOf(definition, { controls: { window: "day" } }),
      );

      const hour = within(element).getByRole("radio", { name: "Hour" });
      expect(hour).toBeDisabled();
      hour.click();

      expect(calls.setControl).not.toHaveBeenCalled();
    });

    it("draws a switch control with its description, and reports the state as the words true and false", async () => {
      const definition: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        controls: [
          {
            kind: "switch",
            id: "small",
            label: "Include small values",
            description: "Below 2.5.",
            default: false,
          },
        ],
      };
      const { element, calls } = await mountItem(
        layerOf(definition, { controls: { small: "false" } }),
      );

      const wrapper = within(element).getByTestId(
        "layer-control-sample-points-small",
      );
      const control = within(wrapper).getByRole("switch", {
        name: "Include small values",
      });
      expect(control).toHaveAccessibleDescription("Below 2.5.");

      control.click();

      expect(calls.setControl).toHaveBeenCalledExactlyOnceWith("small", "true");
    });

    it("does not report from a disabled switch control", async () => {
      const { element, calls } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, {
          controls: { window: "hour", small: "false" },
        }),
      );

      const control = within(element).getByRole("switch", {
        name: "Include small values",
      });
      expect(control).toBeDisabled();
      control.click();

      expect(calls.setControl).not.toHaveBeenCalled();
    });

    describe("a date", () => {
      const definition = SAMPLE_TILE_LAYER;
      const date = (element: LayerItemElement) =>
        within(element).getByTestId(
          "layer-control-sample-imagery-date",
        ) as HTMLInputElement;
      const dated = layerOf(definition, {
        controls: { date: "2026-11-05", opacity: "0.8" },
      });

      it("is a labelled native input, bounded and set to the layer's day", async () => {
        const { element } = await mountItem(dated);

        const input = date(element);
        expect(input.type).toBe("date");
        expect(input.min).toBe("2024-02-29");
        expect(input.max).toBe("2026-11-08");
        expect(input.value).toBe("2026-11-05");
        expect(input.className).toBe(nativeInput);
        expect(within(element).getByLabelText("Date")).toBe(input);
        expect(input.closest("label")?.className).toBe(styles.field);
      });

      it("reports the day a person chose", async () => {
        const { element, calls } = await mountItem(dated);

        fireEvent.input(date(element), { target: { value: "2025-05-05" } });

        expect(calls.setControl).toHaveBeenCalledExactlyOnceWith(
          "date",
          "2025-05-05",
        );
      });

      it("reports nothing for an emptied input, and shows the layer's day again", async () => {
        const { element, calls } = await mountItem(dated);

        fireEvent.input(date(element), { target: { value: "" } });
        await element.updateComplete;

        expect(calls.setControl).not.toHaveBeenCalled();
        expect(date(element).value).toBe("2026-11-05");
      });

      it("shows the layer's day again when the parent keeps the old one", async () => {
        const { element, calls } = await mountItem(dated);

        fireEvent.input(date(element), { target: { value: "2025-05-05" } });
        await element.updateComplete;

        expect(calls.setControl).toHaveBeenCalledOnce();
        expect(date(element).value).toBe("2026-11-05");
      });

      it("is disabled while the layer's condition is not met", async () => {
        const gated: LayerDefinition = {
          ...definition,
          controls: [
            {
              kind: "date",
              id: "date",
              label: "Date",
              min: "2024-02-29",
              max: { daysAgo: 1 },
              default: { daysAgo: 1 },
              enabledWhen: { control: "other", in: ["yes"] },
            },
          ],
        };
        const { element } = await mountItem(layerOf(gated));

        expect(date(element)).toBeDisabled();
      });
    });

    describe("a date and time", () => {
      const timed = layerOf(SAMPLE_TIME_LAYER, {
        controls: { time: "2026-11-09t0600", opacity: "0.8" },
      });

      it("is drawn by the date and time element, which takes the control's test id and its own ids", async () => {
        const { element } = await mountItem(timed, { idPrefix: ":r9:" });

        const group = within(element).getByRole("group", {
          name: "Time shown",
        });
        expect(group.parentElement?.localName).toMatch(/^mapcairn-date-time-/);
        expect(group.parentElement?.className).toBe(elementHost);
        expect(
          within(element).getByTestId("layer-control-sample-rain-time-date"),
        ).toHaveValue("2026-11-09");
        expect(
          within(element).getByTestId("layer-control-sample-rain-time-time"),
        ).toHaveValue("2026-11-09t0600");
        expect(
          element.querySelector("[id='" + ":r9:-control-time-status']"),
        ).not.toBeNull();
      });

      it("reports a day typed with the control's id, and a time chosen as the layer's value", async () => {
        const { element, calls } = await mountItem(timed);

        fireEvent.input(
          within(element).getByTestId("layer-control-sample-rain-time-date"),
          { target: { value: "2026-11-01" } },
        );
        fireEvent.change(
          within(element).getByTestId("layer-control-sample-rain-time-time"),
          { target: { value: "2026-11-09t0530" } },
        );

        expect(calls.changeDay).toHaveBeenCalledExactlyOnceWith(
          "time",
          "2026-11-01",
        );
        expect(calls.setControl).toHaveBeenCalledExactlyOnceWith(
          "time",
          "2026-11-09t0530",
        );
      });

      it("is disabled, with both inputs, while the condition is not met", async () => {
        const gated: LayerDefinition = {
          ...SAMPLE_TIME_LAYER,
          controls: [
            {
              ...(SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition),
              enabledWhen: { control: "other", in: ["yes"] },
            },
          ],
        };
        const { element } = await mountItem(
          layerOf(gated, { controls: { time: "2026-11-09t0600" } }),
        );

        expect(
          within(element).getByRole("group", { name: "Time shown" }),
        ).toBeDisabled();
      });
    });

    describe("a slider", () => {
      const heat = layerOf(SAMPLE_HEATMAP_LAYER, {
        controls: { radius: "20", intensity: "1", opacity: "0.8" },
      });
      const slider = (element: LayerItemElement, id: string) =>
        within(
          within(element).getByTestId(`layer-control-sample-heat-${id}`),
        ).getByRole("slider") as HTMLInputElement;

      it("shows the label, the value with its unit and a range of the layer's", async () => {
        const { element } = await mountItem(heat);

        const radius = slider(element, "radius");
        expect(radius).toHaveAccessibleName("Radius");
        expect(radius.min).toBe("4");
        expect(radius.max).toBe("80");
        expect(radius.step).toBe("2");
        expect(radius.value).toBe("20");
        expect(radius).toHaveAttribute("aria-valuetext", "20 px");
        expect(slider(element, "opacity")).toHaveAttribute(
          "aria-valuetext",
          "80%",
        );
      });

      it("reports a move rounded as the control rounds it", async () => {
        const { element, calls } = await mountItem(heat);

        fireEvent.input(slider(element, "opacity"), {
          target: { value: "0.75" },
        });
        fireEvent.input(slider(element, "intensity"), {
          target: { value: "2.5" },
        });

        expect(calls.setControl).toHaveBeenNthCalledWith(1, "opacity", "0.75");
        expect(calls.setControl).toHaveBeenNthCalledWith(2, "intensity", "2.5");
      });

      it("is given the page's reading direction", async () => {
        const { element } = await mountItem(heat, { direction: "rtl" });

        expect(
          within(element)
            .getByTestId("layer-control-sample-heat-radius")
            .querySelector("[dir]"),
        ).toHaveAttribute("dir", "rtl");
      });

      it("reads a new value from the layer, and a new unit", async () => {
        const { element } = await mountItem(heat);

        await show(
          element,
          layerOf(SAMPLE_HEATMAP_LAYER, {
            controls: { radius: "30", intensity: "1", opacity: "0.8" },
          }),
        );

        expect(slider(element, "radius").value).toBe("30");
        expect(slider(element, "radius")).toHaveAttribute(
          "aria-valuetext",
          "30 px",
        );
      });

      it("is disabled, and cannot be moved, while the layer's condition is not met", async () => {
        const gated: LayerDefinition = {
          ...SAMPLE_HEATMAP_LAYER,
          controls: [
            {
              kind: "opacity",
              id: "opacity",
              label: "Opacity",
              default: 0.8,
              enabledWhen: { control: "other", in: ["yes"] },
            },
          ],
        };
        const { element } = await mountItem(
          layerOf(gated, { controls: { opacity: "0.8" } }),
        );

        expect(slider(element, "opacity")).toBeDisabled();
      });
    });

    it("keeps each control, and the focus in it, while the layer's view changes", async () => {
      const state = (value: string) =>
        layerOf(SAMPLE_HEATMAP_LAYER, {
          controls: { radius: value, intensity: "1", opacity: "0.8" },
        });
      const { element } = await mountItem(state("20"));
      const radius = within(element).getByRole("slider", { name: "Radius" });
      radius.focus();

      await show(element, state("22"));

      expect(within(element).getByRole("slider", { name: "Radius" })).toBe(
        radius,
      );
      expect(document.activeElement).toBe(radius);
    });

    it("makes the controls afresh when the layer is turned off and on", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_FEED_LAYER));
      const before = within(element).getByRole("radiogroup", {
        name: "Period",
      });

      await show(element, layerOf(SAMPLE_FEED_LAYER, { enabled: false }));
      expect(within(element).queryByRole("radiogroup")).toBeNull();
      await show(element, layerOf(SAMPLE_FEED_LAYER));

      expect(
        within(element).getByRole("radiogroup", { name: "Period" }),
      ).not.toBe(before);
    });

    it("gives the controls of two items on a page ids of their own", async () => {
      await mountItem(
        layerOf(SAMPLE_HEATMAP_LAYER, {
          controls: { radius: "20", intensity: "1", opacity: "0.8" },
        }),
        { idPrefix: ":a:" },
      );
      await mountItem(
        layerOf(SAMPLE_HEATMAP_LAYER, {
          controls: { radius: "20", intensity: "1", opacity: "0.8" },
        }),
        { idPrefix: ":b:" },
      );

      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.some((id) => id.startsWith(":a:-control-"))).toBe(true);
      expect(ids.some((id) => id.startsWith(":b:-control-"))).toBe(true);
    });
  });

  describe("the disclosure", () => {
    const savable = { ...SAMPLE_FEED_LAYER, saveFeatures: true };
    const full = () =>
      layerOf(savable, {
        features: sorted(2),
        sorted: sorted(2),
        sortId: "newest",
      });
    const disclosure = (element: LayerItemElement) =>
      element.querySelector(
        "[data-testid='layer-details-sample-points']",
      ) as HTMLDetailsElement;

    it("keeps the switch and the status line outside it, and the controls, hint, list and downloads inside", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_TIME_LAYER, {
          controls: { time: "2026-11-09t0600", opacity: "0.8" },
          status: { kind: "ready", updatedAt: NOW, count: 1, capped: false },
        }),
      );
      const details = element.querySelector(
        "details[data-testid^='layer-details-']",
      ) as HTMLDetailsElement;

      expect(details).not.toBeNull();
      expect(details.querySelector("summary")).toHaveTextContent("Details");
      expect(details.contains(element.querySelector("[role='switch']"))).toBe(
        false,
      );
      expect(
        details.contains(
          element.querySelector("[data-testid^='layer-status-']"),
        ),
      ).toBe(false);
      expect(
        details.querySelector("[data-testid^='layer-control-']"),
      ).not.toBeNull();
    });

    it("holds the list of features and the download buttons", async () => {
      const { element } = await mountItem(full());

      const details = disclosure(element);
      expect(
        details.querySelector("[data-testid='layer-list-sample-points']"),
      ).not.toBeNull();
      expect(
        details.querySelector(
          "[data-testid='layer-save-geojson-sample-points']",
        ),
      ).not.toBeNull();
    });

    it("holds the key and the hint to tap the map", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_IDENTIFY_LAYER));

      const details = element.querySelector("details") as HTMLDetailsElement;
      expect(
        details.querySelector("[data-testid^='layer-identify-hint-']"),
      ).not.toBeNull();
    });

    it("is closed until a person opens it, and tells the parent at the click, before the browser's toggle event", async () => {
      const { element, calls } = await mountItem(full());
      expect(disclosure(element).open).toBe(false);

      disclosure(element).querySelector("summary")?.click();

      expect(calls.setExpanded).toHaveBeenCalledWith(true);
      expect(calls.setExpanded).not.toHaveBeenCalledWith(false);
    });

    it("leaves the opening and closing to the state the parent draws, not to the browser's own toggle", async () => {
      const { element } = await mountItem(full());
      const click = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });

      disclosure(element).querySelector("summary")?.dispatchEvent(click);

      expect(click.defaultPrevented).toBe(true);
      expect(disclosure(element).open).toBe(false);
    });

    it("records what the browser did when it opened the disclosure itself, so the next press closes it", async () => {
      const { element, calls } = await mountItem(full());

      disclosure(element).open = true;
      disclosure(element).dispatchEvent(new Event("toggle"));
      expect(calls.setExpanded).toHaveBeenCalledWith(true);

      disclosure(element).querySelector("summary")?.click();
      expect(calls.setExpanded).toHaveBeenLastCalledWith(false);
    });

    it("takes a toggle that only follows a draw as no choice", async () => {
      const { element, calls } = await mountItem(full());

      disclosure(element).dispatchEvent(new Event("toggle"));

      expect(calls.setExpanded).not.toHaveBeenCalled();
    });

    it("follows what the parent says about it, whether the person's last choice or not", async () => {
      const { element } = await mountItem(full());

      await show(element, full(), { expanded: true });
      expect(disclosure(element).open).toBe(true);

      await show(element, full(), { expanded: false });
      expect(disclosure(element).open).toBe(false);
    });

    it("stays open when a person has opened it and a draw comes before the browser's toggle event", async () => {
      const { element } = await mountItem(full());

      disclosure(element).open = true;
      await show(element, full(), { online: false });

      expect(disclosure(element).open).toBe(true);
    });

    it("names its summary with the visible word first, then the layer", async () => {
      const { element } = await mountItem(full());

      const summary = disclosure(element).querySelector("summary");
      expect(summary).toHaveTextContent("Details");
      expect(summary?.getAttribute("aria-label")).toBe(
        "Details for Sample points",
      );
    });

    it("stays closed for a disclaimer, which is drawn outside it and so is never hidden", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_ALERT_LAYER));

      const details = element.querySelector("details") as HTMLDetailsElement;
      expect(details.open).toBe(false);
      expect(details.querySelector("summary")?.hidden).toBe(false);
      const note = within(element).getByText(
        "Automatic estimates. Check official sources before acting.",
      );
      expect(details.contains(note)).toBe(false);
    });

    it("opens for a failed load with no summary button", async () => {
      const failing = layerOf(savable, {
        features: sorted(2),
        sorted: sorted(2),
        status: { kind: "error", error: "network" },
      });
      const { element } = await mountItem(failing);

      expect(disclosure(element).open).toBe(true);
      expect(disclosure(element).querySelector("summary")?.hidden).toBe(true);
    });

    it("stays open, with its focus, when a failed load is well again, until the person closes it", async () => {
      const failing = layerOf(savable, {
        features: sorted(2),
        sorted: sorted(2),
        status: { kind: "error", error: "network" },
      });
      const { element, calls } = await mountItem(failing);
      const control = disclosure(element).querySelector<HTMLElement>(
        "button, input, select",
      );
      control?.focus();

      await show(element, full());
      await Promise.resolve();

      expect(disclosure(element).open).toBe(true);
      expect(disclosure(element).querySelector("summary")?.hidden).toBe(false);
      expect(calls.setExpanded).toHaveBeenCalledWith(true);
      expect(control).not.toBeNull();
      expect(document.activeElement).toBe(control);

      await show(element, full(), { expanded: true });
      disclosure(element).querySelector("summary")?.click();
      expect(calls.setExpanded).toHaveBeenLastCalledWith(false);
    });

    it("is not drawn when the layer has nothing to put in it", async () => {
      const { element } = await mountItem(
        layerOf({ ...SAMPLE_TILE_LAYER, controls: [] }),
      );

      expect(element.querySelector("details")).toBeNull();
      expect(within(element).queryByText("Details")).toBeNull();
    });
  });

  describe("the key, hint and disclaimer", () => {
    it("draws the key as the layer's own list, with a glyph of the map's for each row", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_ALERT_LAYER));

      const key = within(element).getByRole("list", {
        name: "Key for Sample alerts",
      });
      expect(key).toBe(
        within(element).getByTestId("layer-legend-sample-alerts"),
      );
      expect(key.querySelectorAll("li svg").length).toBeGreaterThan(1);
    });

    it("gives the hatched glyphs of two items ids of their own", async () => {
      await mountItem(layerOf(SAMPLE_AREA_LAYER), { idPrefix: ":a:" });
      await mountItem(layerOf(SAMPLE_AREA_LAYER), { idPrefix: ":b:" });

      const patterns = [...document.querySelectorAll("pattern")].map(
        (pattern) => pattern.id,
      );
      expect(patterns.length).toBeGreaterThan(0);
      expect(new Set(patterns).size).toBe(patterns.length);
    });

    it("draws no key for a layer without one", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_TILE_LAYER));

      expect(element.querySelector("[data-testid^='layer-legend']")).toBeNull();
    });

    it("says a tap gives details only when the view says so", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_IDENTIFY_LAYER));

      expect(
        within(element).getByTestId("layer-identify-hint-sample-flood"),
      ).toHaveTextContent("Tap the map to see details for this layer.");

      await show(
        element,
        layerOf(SAMPLE_IDENTIFY_LAYER, {
          status: { kind: "tiles-unavailable" },
        }),
      );

      expect(
        within(element).queryByTestId("layer-identify-hint-sample-flood"),
      ).toBeNull();
    });

    it("draws the disclaimer beside a warning, and none without one", async () => {
      const { element } = await mountItem(layerOf(SAMPLE_ALERT_LAYER));

      const note = within(element).getByText(
        "Automatic estimates. Check official sources before acting.",
      );
      expect(note.className).toBe(styles.disclaimer);
      expect(note.querySelector("svg")).not.toBeNull();
      const none = await mountItem(layerOf(SAMPLE_FEED_LAYER));
      expect(none.element.querySelector(`.${styles.disclaimer}`)).toBeNull();
    });
  });

  describe("the list", () => {
    const listed = (count = 3, more: Partial<DataLayerState> = {}) =>
      layerOf(SAMPLE_FEED_LAYER, {
        features: sorted(count),
        sorted: sorted(count),
        sortId: "newest",
        ...more,
      });
    const list = (element: LayerItemElement) =>
      within(element).getByTestId("layer-list-sample-points");

    it("is a closed disclosure with the count in its summary", async () => {
      const { element } = await mountItem(listed());

      const details = list(element);
      expect(details.localName).toBe("details");
      expect((details as HTMLDetailsElement).open).toBe(false);
      expect(details.querySelector("summary")).toHaveTextContent(
        "List of 3 on the map",
      );
    });

    it("draws no list when nothing is loaded", async () => {
      const { element } = await mountItem(listed(0));

      expect(element.querySelector("[data-testid^='layer-list-']")).toBeNull();
    });

    it("draws a row for each feature: its glyph, title and second line, and the words that say it shows on the map", async () => {
      const { element } = await mountItem(listed(2));

      const rows = within(list(element)).getAllByTestId("layer-list-row");
      expect(rows).toHaveLength(2);
      const [first] = rows as HTMLElement[];
      expect(first?.localName).toBe("button");
      expect(first?.parentElement?.localName).toBe("li");
      expect(first?.parentElement?.parentElement?.localName).toBe("ul");
      expect(first?.querySelector("svg")).not.toBeNull();
      expect(first?.querySelector(`.${styles.rowTitle} bdi`)).toHaveTextContent(
        "Point p0",
      );
      expect(first?.querySelector(`.${visuallyHidden}`)?.textContent).toBe(
        ", show on map",
      );
    });

    it("reports the position of the row a person pressed", async () => {
      const { element, calls } = await mountItem(listed(3));

      const rows = within(list(element)).getAllByTestId("layer-list-row");
      (rows[2] as HTMLElement).click();

      expect(calls.show).toHaveBeenCalledExactlyOnceWith(2);
    });

    it("offers the sorts and reports the one chosen", async () => {
      const { element, calls } = await mountItem(listed());

      const sort = within(list(element)).getByRole("radiogroup", {
        name: "Sort by",
      });
      expect(
        within(sort).getByRole("radio", { name: "Newest" }),
      ).toHaveAttribute("aria-checked", "true");

      within(sort).getByRole("radio", { name: "Largest" }).click();

      expect(calls.setSort).toHaveBeenCalledExactlyOnceWith("largest");
    });

    it("offers no sort control for a layer with one sort", async () => {
      const single: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        list: {
          ...SAMPLE_FEED_LAYER.list,
          sorts: SAMPLE_FEED_LAYER.list.sorts.slice(0, 1),
        },
      };
      const { element } = await mountItem(
        layerOf(single, { features: sorted(2), sorted: sorted(2) }),
      );

      expect(within(list(element)).queryByRole("radiogroup")).toBeNull();
    });

    it("offers Show all while rows are left out, and asks the parent for them", async () => {
      const { element, calls } = await mountItem(listed(51));
      const more = within(list(element)).getByRole("button", {
        name: "Show all 51",
      });

      more.click();

      expect(calls.showAll).toHaveBeenCalledOnce();
      await show(element, listed(51), { showAll: true });
      expect(
        within(list(element)).queryByRole("button", { name: /Show all/ }),
      ).toBeNull();
      expect(
        within(list(element)).getAllByTestId("layer-list-row"),
      ).toHaveLength(51);
    });

    it("keeps the disclosure open, and the rows' nodes, when a row arrives", async () => {
      const { element } = await mountItem(listed(2));
      (list(element) as HTMLDetailsElement).open = true;
      const first = within(list(element)).getAllByTestId("layer-list-row")[0];

      await show(element, listed(3));

      expect((list(element) as HTMLDetailsElement).open).toBe(true);
      expect(within(list(element)).getAllByTestId("layer-list-row")[0]).toBe(
        first,
      );
    });

    it("closes the disclosure when the layer is turned off and on", async () => {
      const { element } = await mountItem(listed(2));
      (list(element) as HTMLDetailsElement).open = true;

      await show(element, listed(2, { enabled: false }));
      await show(element, listed(2));

      expect((list(element) as HTMLDetailsElement).open).toBe(false);
    });

    it("gives each row's hatched glyph a pattern of its own", async () => {
      const areas = sorted(2).map((feature, index) => ({
        ...feature,
        fields: { ...feature.fields, density: 250 + index },
      }));
      const { element } = await mountItem(
        layerOf(SAMPLE_AREA_LAYER, { features: areas, sorted: areas }),
      );

      const patterns = [...element.querySelectorAll("pattern")].map(
        (pattern) => pattern.id,
      );
      expect(patterns.length).toBeGreaterThan(2);
      expect(new Set(patterns).size).toBe(patterns.length);
    });
  });

  describe("the save buttons", () => {
    const savable = layerOf(
      { ...SAMPLE_FEED_LAYER, saveFeatures: true },
      { features: sorted(2), sorted: sorted(2) },
    );

    it("are drawn by the save element, with its words, for a layer that offers them", async () => {
      const { element } = await mountItem(savable);

      const group = within(element).getByRole("group", {
        name: "Save the features of Sample points",
      });
      expect(group.parentElement?.localName).toMatch(
        /^mapcairn-save-features-/,
      );
      expect(group.parentElement?.className).toBe(elementHost);
      expect(
        within(element).getByTestId("layer-save-geojson-sample-points"),
      ).toBeInTheDocument();
    });

    it("are not drawn for a layer that does not", async () => {
      const { element } = await mountItem(
        layerOf(SAMPLE_FEED_LAYER, { features: sorted(2), sorted: sorted(2) }),
      );

      expect(within(element).queryByRole("group", { name: /Save/ })).toBeNull();
    });

    it("report the file type of the button pressed", async () => {
      const { element, calls } = await mountItem(savable);

      within(element).getByTestId("layer-save-csv-sample-points").click();
      within(element).getByTestId("layer-save-geojson-sample-points").click();

      expect(calls.save).toHaveBeenNthCalledWith(1, "csv");
      expect(calls.save).toHaveBeenNthCalledWith(2, "geojson");
    });

    it("are told the outcome, which they write beside the buttons", async () => {
      const { element } = await mountItem(savable);
      expect(
        within(element).queryByTestId("layer-save-status-sample-points"),
      ).toBeNull();

      element.outcome = "Saved 2 features.";
      await element.updateComplete;

      expect(
        within(element).getByTestId("layer-save-status-sample-points"),
      ).toHaveTextContent("Saved 2 features.");
    });

    it("are told the outcome as they first draw", async () => {
      const { element } = await mountItem(savable, { outcome: "Saved." });

      expect(
        within(element).getByTestId("layer-save-status-sample-points"),
      ).toHaveTextContent("Saved.");
    });
  });

  it("draws the words it is given, and none of its own", async () => {
    const translated = new FakeMessageCatalogue({
      overrides: {
        "app.tryAgain": "Probeer weer",
        "layers.list.summary": "Lys van {count} op die kaart",
      },
    });
    const element = document.createElement(tags.layerItem) as LayerItemElement;
    element.view = layerItemView({
      layer: layerOf(SAMPLE_FEED_LAYER, {
        status: { kind: "error", error: "network" },
        features: sorted(1),
        sorted: sorted(1),
      }),
      messages: translated,
      online: true,
      formatters: createFormatterRegistry(),
      now: NOW,
      showAll: false,
      expanded: false,
    });
    await mountElement(element);

    expect(
      within(element).getByRole("button", { name: "Probeer weer" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Lys van/)).toBeInTheDocument();
  });

  it("does nothing for an action whose callback is not set", async () => {
    const element = document.createElement(tags.layerItem) as LayerItemElement;
    element.view = viewOf(
      layerOf(SAMPLE_FEED_LAYER, {
        status: { kind: "error", error: "network" },
        features: sorted(51),
        sorted: sorted(51),
        controls: { window: "day", small: "false" },
      }),
    );
    await mountElement(element);

    enableSwitch(element).click();
    within(element).getByRole("button", { name: "Try again" }).click();
    within(element).getByRole("radio", { name: "Hour" }).click();
    within(element).getByRole("button", { name: "Show all 51" }).click();
    within(element).getAllByTestId("layer-list-row")[0]?.click();

    expect(element.isConnected).toBe(true);
  });

  it("waits for the controls it draws before its update is complete", async () => {
    const element = document.createElement(tags.layerItem) as LayerItemElement;
    element.view = viewOf(layerOf(SAMPLE_FEED_LAYER), { expanded: true });
    document.body.append(element);

    await element.updateComplete;

    expect(
      within(element).getByRole("switch", { name: "Sample points" }),
    ).toBeVisible();
    expect(
      within(element).getByRole("radiogroup", { name: "Period" }),
    ).toBeVisible();
    expect(within(element).getAllByRole("radio")).toHaveLength(2);
    element.remove();
  });
});
