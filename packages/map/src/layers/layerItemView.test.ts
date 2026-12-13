// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type DateTimeControlDefinition,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  SAMPLE_VECTOR_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  type ControlView,
  clockKey,
  type LayerItemViewInput,
  LIST_PAGE,
  layerItemView,
  type SliderView,
} from "./layerItemView";
import type { LayerFailure, LayerStatus } from "./layerStatus";
import type { DataLayerState } from "./layerTypes";

const NOW = Date.UTC(2026, 10, 9, 12);
const UPDATED = Date.UTC(2026, 10, 9, 11, 5);
const messages = new FakeMessageCatalogue();
const formatters = createFormatterRegistry();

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

function view(layer: DataLayerState, more: Partial<LayerItemViewInput> = {}) {
  return layerItemView({
    layer,
    messages,
    online: true,
    formatters,
    now: NOW,
    showAll: false,
    expanded: false,
    ...more,
  });
}

function details(
  layer: DataLayerState,
  more: Partial<LayerItemViewInput> = {},
) {
  const { details: shown } = view(layer, more);
  if (shown === null) {
    throw new Error("The layer is off.");
  }
  return shown;
}

function statusOf(status: LayerStatus, more: Partial<LayerItemViewInput> = {}) {
  return details(layerOf(SAMPLE_FEED_LAYER, { status }), more).status;
}

function control(layer: DataLayerState, index = 0): ControlView {
  return details(layer).controls[index] as ControlView;
}

describe("layerItemView", () => {
  describe("the switch", () => {
    it("says the layer's name and description, and whether it is on", () => {
      expect(view(layerOf(SAMPLE_FEED_LAYER, { enabled: false }))).toEqual({
        id: "sample-points",
        name: "Sample points",
        description: "Points from a sample feed.",
        enabled: false,
        details: null,
      });
      expect(view(layerOf(SAMPLE_FEED_LAYER)).enabled).toBe(true);
    });

    it("looks a host's keyed name and description up by key", () => {
      const keyed: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        name: { key: "host.points.name", text: "Sample points" },
        description: { key: "host.points.description", text: "A sample." },
      };
      const translated = new FakeMessageCatalogue({
        definitionTexts: {
          "host.points.name": "Voorbeeldpunte",
          "host.points.description": "'n Voorbeeld.",
        },
      });

      const { name, description } = view(layerOf(keyed, { enabled: false }), {
        messages: translated,
      });

      expect(name).toBe("Voorbeeldpunte");
      expect(description).toBe("'n Voorbeeld.");
    });
  });

  describe("the status line", () => {
    it("says nothing for a layer that is on and has not reported", () => {
      expect(statusOf({ kind: "on" })).toBeNull();
    });

    it("says it is loading", () => {
      expect(statusOf({ kind: "loading" })).toEqual({
        kind: "plain",
        text: messages.t("layers.status.loading", {}),
      });
    });

    it("says when it updated and how many features show, or that the first are drawn", () => {
      const time = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(UPDATED);

      expect(statusOf({ kind: "ready", count: 3, updatedAt: UPDATED })).toEqual(
        {
          kind: "plain",
          text: messages.plural("layers.status.updated", { time, count: 3 }),
        },
      );
      expect(
        statusOf({ kind: "ready", count: 3, updatedAt: UPDATED, capped: true }),
      ).toEqual({
        kind: "plain",
        text: messages.plural("layers.status.updatedCapped", {
          time,
          count: 3,
        }),
      });
    });

    it("says an empty result in the layer's own words", () => {
      const status = statusOf({ kind: "empty", updatedAt: UPDATED });

      expect(status?.kind).toBe("plain");
      expect(status?.text).toContain("No sample points right now.");
    });

    it("says which level to zoom to, in or out", () => {
      const zoomIn = statusOf({ kind: "zoom-in", level: 5 } as LayerStatus);
      const zoomOut = statusOf({ kind: "zoom-out", level: 9 } as LayerStatus);

      expect(zoomIn).toMatchObject({ kind: "plain" });
      expect(zoomIn?.text).toContain("5");
      expect(zoomOut).toMatchObject({ kind: "plain" });
      expect(zoomOut?.text).toContain("9");
    });

    it("says it is waiting for imagery, apart from the plain words", () => {
      const status = details(
        layerOf(SAMPLE_TILE_LAYER, { status: { kind: "tiles-slow" } }),
      ).status;

      expect(status).toMatchObject({ kind: "waiting" });
      expect(status?.text).not.toBe("");
    });

    it("says no imagery was found for the chosen time, and that the format is wrong, as problems with no retry", () => {
      const unavailable = details(
        layerOf(SAMPLE_TILE_LAYER, {
          status: { kind: "tiles-unavailable" },
          controls: { date: "2026-11-08", opacity: "0.8" },
        }),
      ).status;
      const wrongFormat = details(
        layerOf(SAMPLE_TILE_LAYER, { status: { kind: "tiles-format" } }),
      ).status;

      expect(unavailable).toMatchObject({ kind: "problem" });
      expect(unavailable?.text).toContain("2026");
      expect(wrongFormat).toMatchObject({ kind: "problem" });
      expect(wrongFormat?.text).not.toBe(unavailable?.text);
      expect(wrongFormat).not.toHaveProperty("tryAgain");
    });

    it("offers Try again with a failure, worded for what failed", () => {
      expect(statusOf({ kind: "error", error: "invalid" })).toEqual({
        kind: "error",
        text: messages.t("layers.status.loadFailedInvalid", {}),
        tryAgain: "Try again",
      });
      expect(statusOf({ kind: "error", error: "network" })).toMatchObject({
        text: messages.t("layers.status.loadFailedNetwork", {}),
      });
      expect(statusOf({ kind: "error", error: "unauthorised" })).toMatchObject({
        text: "Could not load: access was refused.",
        tryAgain: "Try again",
      });
      expect(statusOf({ kind: "error", error: "server" })).toMatchObject({
        text: "Could not load: the provider had a problem.",
        tryAgain: "Try again",
      });
      expect(statusOf({ kind: "error", error: "rate-limited" })).toMatchObject({
        text: "Could not load: too many requests. Wait a moment.",
        tryAgain: "Try again",
      });
    });

    it("words a failure kind it does not know as invalid", () => {
      const later = "from-a-later-release" as LayerFailure;
      expect(statusOf({ kind: "error", error: later })).toMatchObject({
        text: messages.t("layers.status.loadFailedInvalid", {}),
      });
    });

    it("says a failure happened offline only while the device is still offline", () => {
      const failure: LayerStatus = {
        kind: "error",
        error: "network",
        offline: true,
      };

      expect(statusOf(failure, { online: false })).toMatchObject({
        text: messages.t("layers.status.loadFailedOffline", {}),
      });
      expect(statusOf(failure, { online: true })).toMatchObject({
        text: messages.t("layers.status.loadFailedNetwork", {}),
      });
    });
  });

  describe("controls", () => {
    it("says a segmented control's choices and chosen value, and whether its condition is met", () => {
      const state = layerOf(SAMPLE_FEED_LAYER, {
        controls: { window: "hour", small: "false" },
      });

      expect(control(state, 0)).toEqual({
        kind: "segmented",
        id: "window",
        label: "Period",
        options: [
          { value: "hour", label: "Hour" },
          { value: "day", label: "Day" },
        ],
        value: "hour",
        disabled: false,
      });
      expect(control(state, 1)).toEqual({
        kind: "switch",
        id: "small",
        label: "Include small values",
        description: undefined,
        checked: false,
        disabled: true,
      });
    });

    it("says a switch is on only for the value true", () => {
      const state = layerOf(SAMPLE_FEED_LAYER, {
        controls: { window: "day", small: "true" },
      });

      expect(control(state, 1)).toMatchObject({
        checked: true,
        disabled: false,
      });
    });

    it("bounds a date control by the clock", () => {
      const state = layerOf(SAMPLE_TILE_LAYER, {
        controls: { date: "2026-11-05", opacity: "0.8" },
      });

      expect(control(state, 0)).toEqual({
        kind: "date",
        id: "date",
        label: "Date",
        min: "2024-02-29",
        max: "2026-11-08",
        value: "2026-11-05",
        disabled: false,
      });
    });

    it("hands a date and time control its words and times", () => {
      const state = layerOf(SAMPLE_TIME_LAYER, {
        controls: { time: "2026-11-09t0600", opacity: "0.8" },
      });

      const shown = control(state, 0);

      expect(shown).toMatchObject({ kind: "datetime", id: "time" });
      expect(shown.kind === "datetime" && shown.content.value).toBe(
        "2026-11-09t0600",
      );
      expect(shown.kind === "datetime" && shown.content.label).toBe(
        (SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition).label,
      );
    });

    it("reads a range's unit after its value, and reports three places", () => {
      const state = layerOf(SAMPLE_HEATMAP_LAYER, {
        controls: { radius: "20", intensity: "1", opacity: "0.8" },
      });

      const radius = control(state, 0) as SliderView;
      const intensity = control(state, 1) as SliderView;

      expect(radius).toMatchObject({
        kind: "slider",
        min: 4,
        max: 80,
        step: 2,
        value: 20,
        label: "Radius",
      });
      expect(radius.format(24)).toBe("24 px");
      expect(intensity.format(2.5)).toBe("2.5");
      expect(intensity.report(0.30000000000000004)).toBe("0.3");
      expect(intensity.report(2.12345)).toBe("2.123");
    });

    it("draws an opacity as a percentage between a tenth and one, and reports two places", () => {
      const state = layerOf(SAMPLE_HEATMAP_LAYER, {
        controls: { radius: "20", intensity: "1", opacity: "0.8" },
      });

      const opacity = control(state, 2) as SliderView;

      expect(opacity).toMatchObject({
        kind: "slider",
        id: "opacity",
        min: 0.1,
        max: 1,
        step: 0.05,
        value: 0.8,
      });
      expect(opacity.format(0.85)).toBe("85%");
      expect(opacity.report(0.8500000000000001)).toBe("0.85");
      expect(opacity.report(0.123)).toBe("0.12");
    });

    it("disables a slider whose condition is not met", () => {
      const definition: LayerDefinition = {
        ...SAMPLE_TILE_LAYER,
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

      expect(
        control(layerOf(definition, { controls: { opacity: "0.8" } })),
      ).toMatchObject({ disabled: true });
    });

    it("draws no controls for a layer with none", () => {
      expect(details(layerOf(SAMPLE_ALERT_LAYER)).controls).toEqual([]);
    });
  });

  describe("the key, hint and disclaimer", () => {
    it("names the key for the layer and lists its entries", () => {
      const { key } = details(layerOf(SAMPLE_ALERT_LAYER));

      expect(key?.label).toBe("Key for Sample alerts");
      expect(key?.entries.length).toBeGreaterThan(1);
    });

    it("has no key for a layer whose definition has none", () => {
      expect(details(layerOf(SAMPLE_TILE_LAYER)).key).toBeNull();
    });

    it("says a tap gives details only for a layer a tap can ask", () => {
      const askable = layerOf(SAMPLE_IDENTIFY_LAYER);

      expect(details(askable).hint).toBe(
        messages.t("layers.identify.hint", {}),
      );
      expect(
        details({ ...askable, status: { kind: "tiles-unavailable" } }).hint,
      ).toBeNull();
      expect(details(layerOf(SAMPLE_FEED_LAYER)).hint).toBeNull();
    });

    it("carries the disclaimer, and none when the layer has no hazard note", () => {
      expect(details(layerOf(SAMPLE_ALERT_LAYER)).disclaimer).toBe(
        SAMPLE_ALERT_LAYER.disclaimer,
      );
      expect(details(layerOf(SAMPLE_FEED_LAYER)).disclaimer).toBeNull();
    });

    it("leaves the disclaimer out when an earlier layer of the group shows the same one", () => {
      expect(
        details(layerOf(SAMPLE_ALERT_LAYER), { repeatsDisclaimer: true })
          .disclaimer,
      ).toBeNull();
    });
  });

  describe("the disclosure", () => {
    it("stays closed for a layer with a disclaimer: the note is drawn beside the status, not inside", () => {
      const { disclosure } = details(layerOf(SAMPLE_ALERT_LAYER));

      expect(disclosure?.locked).toBe(false);
      expect(disclosure?.open).toBe(false);
    });

    it("is left out for a layer whose only extra is a disclaimer", () => {
      const onlyNote = {
        ...SAMPLE_TILE_LAYER,
        controls: [],
        disclaimer: "Not for warnings.",
      } as LayerDefinition;

      expect(details(layerOf(onlyNote)).disclosure).toBeNull();
    });

    it("stays open for a failed load", () => {
      const failed = layerOf(SAMPLE_ALERT_LAYER, {
        status: { kind: "error", error: "network" },
      });

      expect(details(failed).disclosure?.locked).toBe(true);
    });
  });

  describe("the list", () => {
    const features = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        samplePoint(`p${index}`, { value: index }),
      );

    it("is drawn only for a feed layer with something loaded", () => {
      expect(details(layerOf(SAMPLE_FEED_LAYER)).list).toBeNull();
      expect(
        details(layerOf(SAMPLE_VECTOR_LAYER, { features: features(2) })).list,
      ).toBeNull();
      expect(
        details(layerOf(SAMPLE_FEED_LAYER, { features: features(2) })).list,
      ).not.toBeNull();
    });

    it("counts the features in its summary, and names the sorts when there is a choice", () => {
      const { list } = details(
        layerOf(SAMPLE_FEED_LAYER, {
          features: features(3),
          sortId: "largest",
        }),
      );

      expect(list?.summary).toBe(
        messages.plural("layers.list.summary", { count: 3 }),
      );
      expect(list?.sortLabel).toBe("Sort by");
      expect(list?.sorts).toEqual([
        { value: "newest", label: "Newest" },
        { value: "largest", label: "Largest" },
      ]);
      expect(list?.sortId).toBe("largest");
      expect(list?.showOnMap).toBe("show on map");
    });

    it("has no sort choices when the layer offers one sort", () => {
      const single: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        list: {
          ...SAMPLE_FEED_LAYER.list,
          sorts: SAMPLE_FEED_LAYER.list.sorts.slice(0, 1),
        },
      };

      expect(
        details(layerOf(single, { features: features(2) })).list?.sorts,
      ).toBeNull();
    });

    it("draws a row for each feature: its title, its second line and how the map draws it", () => {
      const { list } = details(
        layerOf(SAMPLE_FEED_LAYER, {
          features: [samplePoint("a", { value: 4 })],
        }),
      );

      expect(list?.rows).toHaveLength(1);
      const [row] = list?.rows ?? [];
      expect(row?.key).toBe("a");
      expect(row?.title).toBe("Point a");
      expect(row?.glyph.kind).toBe("marker");
    });

    it("leaves the second line out when the template says nothing", () => {
      const quiet: LayerDefinition = {
        ...SAMPLE_FEED_LAYER,
        list: { ...SAMPLE_FEED_LAYER.list, secondary: "{missing}" },
      };

      const { list } = details(
        layerOf(quiet, { features: [samplePoint("a")] }),
      );

      expect(list?.rows[0]?.secondary).toBeNull();
    });

    it("names a feature with no title by its layer", () => {
      const { list } = details(
        layerOf(SAMPLE_FEED_LAYER, {
          features: [{ ...samplePoint("a"), fields: { id: "a" } }],
        }),
      );

      expect(list?.rows[0]?.title).toBe("Sample points");
    });

    it("shows a page and offers the rest, until it is asked for all", () => {
      const state = layerOf(SAMPLE_FEED_LAYER, {
        features: features(LIST_PAGE + 5),
      });

      const page = details(state).list;
      const all = details(state, { showAll: true }).list;

      expect(page?.rows).toHaveLength(LIST_PAGE);
      expect(page?.more).toBe(
        messages.plural("layers.list.showAll", { count: LIST_PAGE + 5 }),
      );
      expect(all?.rows).toHaveLength(LIST_PAGE + 5);
      expect(all?.more).toBeNull();
    });

    it("offers no more when the page holds every feature", () => {
      const state = layerOf(SAMPLE_FEED_LAYER, {
        features: features(LIST_PAGE),
      });

      expect(details(state).list?.more).toBeNull();
    });

    it("writes a relative time as of the clock it is given", () => {
      const state = layerOf(SAMPLE_FEED_LAYER, {
        features: [samplePoint("a", { time: NOW - 5 * 60_000 })],
      });

      const soon = details(state).list?.rows[0]?.secondary;
      const later = details(state, { now: NOW + 60 * 60_000 }).list?.rows[0]
        ?.secondary;

      expect(soon).not.toBe(later);
    });
  });

  describe("the save buttons", () => {
    const allowed: LayerDefinition = {
      ...SAMPLE_FEED_LAYER,
      saveFeatures: true,
    };

    it("are offered for a layer that allows saving and holds features", () => {
      const { save } = details(
        layerOf(allowed, { features: [samplePoint("a")] }),
      );

      expect(save?.group).toBe("Save the features of Sample points");
    });

    it.each([
      [
        "a layer that does not allow it",
        layerOf(SAMPLE_FEED_LAYER, { features: [samplePoint("a")] }),
      ],
      ["a layer with no features", layerOf(allowed)],
    ])("are not offered for %s", (_name, state) => {
      expect(details(state).save).toBeNull();
    });
  });
});

describe("clockKey", () => {
  const MINUTE = 60_000;

  it("is the same for every moment inside the first and newest slots of a time control", () => {
    expect(clockKey(SAMPLE_TIME_LAYER, NOW)).toBe(
      clockKey(SAMPLE_TIME_LAYER, NOW + MINUTE),
    );
    expect(clockKey(SAMPLE_TIME_LAYER, NOW)).toBe(
      clockKey(SAMPLE_TIME_LAYER, NOW + 20 * MINUTE),
    );
  });

  it("changes when the clock moves the newest slot", () => {
    expect(clockKey(SAMPLE_TIME_LAYER, NOW)).not.toBe(
      clockKey(SAMPLE_TIME_LAYER, NOW + 30 * MINUTE),
    );
  });

  it("changes when the clock moves the newest day of a date control, and not before", () => {
    const day = 24 * 60 * MINUTE;

    expect(clockKey(SAMPLE_TILE_LAYER, NOW)).toBe(
      clockKey(SAMPLE_TILE_LAYER, NOW + 11 * 60 * MINUTE),
    );
    expect(clockKey(SAMPLE_TILE_LAYER, NOW)).not.toBe(
      clockKey(SAMPLE_TILE_LAYER, NOW + day),
    );
  });

  it("is empty for a layer with no date or time control, whatever the clock says", () => {
    expect(clockKey(SAMPLE_ALERT_LAYER, NOW)).toBe("");
    expect(clockKey(SAMPLE_ALERT_LAYER, NOW + 1_000_000_000)).toBe("");
  });
});
