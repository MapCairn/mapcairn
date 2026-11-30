// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  type FeedLayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  CARD_GLYPH_RADIUS,
  type FeatureCardInput,
  featureCardView,
} from "./featureCardView";
import type { DetailState } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const messages = new FakeMessageCatalogue();
const t = (key: Parameters<FakeMessageCatalogue["t"]>[0]) =>
  messages.t(key, {});

const WITH_LINK: FeedLayerDefinition = {
  ...SAMPLE_ALERT_LAYER,
  card: {
    ...SAMPLE_ALERT_LAYER.card,
    link: { field: "more", label: "More about this" },
  },
};

function input(overrides: Partial<FeatureCardInput> = {}): FeatureCardInput {
  return {
    definition: SAMPLE_ALERT_LAYER,
    feature: samplePoint("a", {
      title: "Alert A",
      level: "Red",
      severity: "Severe",
    }),
    formatters: createFormatterRegistry(),
    messages,
    now: () => NOW,
    detail: null,
    hasChoices: false,
    ...overrides,
  };
}

function detailOf(status: DetailState["status"]): DetailState {
  return { layerId: SAMPLE_ALERT_LAYER.id, featureId: "a", status, shapes: [] };
}

describe("featureCardView", () => {
  it("is null for a layer whose features have no card, without asking the time", () => {
    const now = vi.fn(() => NOW);

    expect(
      featureCardView(input({ definition: SAMPLE_TILE_LAYER, now })),
    ).toBeNull();
    expect(now).not.toHaveBeenCalled();
  });

  it("gives the title, the layer's name and the lines the template fills, leaving out an empty one", () => {
    const view = featureCardView(
      input({ feature: samplePoint("a", { title: "Alert A", level: "Red" }) }),
    );

    expect(view?.title).toBe("Alert A");
    expect(view?.layerName).toBe("Sample alerts");
    expect(view?.lines[0]).toBe("Red alert");
    expect(view?.lines.every((line) => line.trim() !== "")).toBe(true);
    expect(view?.lines).not.toContain("");
  });

  it("falls back to the layer's name when the title fills to nothing", () => {
    const view = featureCardView(
      input({ feature: samplePoint("a", { title: null, level: "Red" }) }),
    );

    expect(view?.title).toBe("Sample alerts");
  });

  it("gives a feed feature the glyph of its class at the card's radius, with the class's words", () => {
    const view = featureCardView(input());

    expect(view?.classLine).toEqual({
      glyph: expect.objectContaining({
        kind: "marker",
        shape: "triangle",
        colour: "vermillion",
        radius: CARD_GLYPH_RADIUS,
      }),
      text: "Red alert",
    });
    expect(CARD_GLYPH_RADIUS).toBe(6);
  });

  it("gives a feature found by a tap no class line, since it has no style", () => {
    const view = featureCardView(
      input({
        definition: SAMPLE_IDENTIFY_LAYER,
        feature: samplePoint("a", { title: "Gauge 4" }),
      }),
    );

    expect(view).not.toBeNull();
    expect(view?.classLine).toBeNull();
    expect(view?.detail).toBeNull();
  });

  it("carries the layer's disclaimer, or none", () => {
    expect(featureCardView(input())?.disclaimer).toBe(
      SAMPLE_ALERT_LAYER.disclaimer,
    );
    expect(
      featureCardView(
        input({ definition: { ...SAMPLE_ALERT_LAYER, disclaimer: undefined } }),
      )?.disclaimer,
    ).toBeNull();
  });

  it("carries the provider's address as given, with its label and the hidden words, for the template to check", () => {
    const view = featureCardView(
      input({
        definition: WITH_LINK,
        feature: samplePoint("a", { more: "https://example.test/a" }),
      }),
    );

    expect(view?.link).toEqual({
      address: "https://example.test/a",
      label: "More about this",
      opensInNewTab: t("layers.card.opensInNewTab"),
    });
  });

  it("has no link when the layer names none, and an empty address when the field is not text", () => {
    expect(featureCardView(input())?.link).toBeNull();
    expect(
      featureCardView(
        input({
          definition: WITH_LINK,
          feature: samplePoint("a", { more: 4 }),
        }),
      )?.link?.address,
    ).toBe("");
  });

  it("offers a way back only when the card was opened from a list", () => {
    expect(featureCardView(input())?.back).toBeNull();
    expect(featureCardView(input({ hasChoices: true }))?.back).toBe(
      t("layers.card.back"),
    );
  });

  it("looks up each fixed word by its own key", () => {
    const words = new FakeMessageCatalogue({
      overrides: {
        "layers.card.close": "close-word",
        "layers.card.showOnMap": "show-word",
        "layers.card.back": "back-word",
        "layers.card.opensInNewTab": "new-tab-word",
        "layers.card.hideArea": "hide-word",
        "layers.tryAgain": "retry-word",
        "layers.card.areaFailed": "failed-word",
        "layers.usesCost": "cost-word",
      },
    });
    const view = (detail: DetailState | null) =>
      featureCardView(
        input({
          definition: WITH_LINK,
          feature: samplePoint("a", { title: "A", more: "https://x.test/" }),
          messages: words,
          hasChoices: true,
          detail,
        }),
      );

    const idle = view(null);
    expect(idle?.close).toBe("close-word");
    expect(idle?.showOnMap).toBe("show-word");
    expect(idle?.back).toBe("back-word");
    expect(idle?.link?.opensInNewTab).toBe("new-tab-word");
    expect(idle?.note).toBe("cost-word");
    expect(view(detailOf("shown"))?.detail?.label).toBe("hide-word");
    expect(view(detailOf("error"))?.detail?.label).toBe("retry-word");
    expect(view(detailOf("error"))?.note).toBe("failed-word");
  });

  it("asks the catalogue for nothing it does not draw", () => {
    const words = new FakeMessageCatalogue();

    featureCardView(input({ messages: words }));

    expect(new Set(words.calls.map((call) => call.key))).toEqual(
      new Set([
        "layers.card.close",
        "layers.card.showOnMap",
        "layers.usesCost",
      ]),
    );
  });

  describe("the affected area", () => {
    it("is offered for a layer with a detail source, with what it costs while it is not shown", () => {
      const view = featureCardView(input());

      expect(view?.detail).toEqual({
        label: "Show affected area",
        busy: false,
        shown: false,
      });
      expect(view?.note).toBe(
        messages.t("layers.usesCost", { cost: "about 300 KB" }),
      );
    });

    it("shows a busy button while it loads, with the same label and note", () => {
      const view = featureCardView(input({ detail: detailOf("loading") }));

      expect(view?.detail).toEqual({
        label: "Show affected area",
        busy: true,
        shown: false,
      });
      expect(view?.note).toBe(
        messages.t("layers.usesCost", { cost: "about 300 KB" }),
      );
    });

    it("offers to hide it once shown, and drops the note", () => {
      const view = featureCardView(input({ detail: detailOf("shown") }));

      expect(view?.detail).toEqual({
        label: t("layers.card.hideArea"),
        busy: false,
        shown: true,
      });
      expect(view?.note).toBeNull();
    });

    it("offers to try again after a failure, and says it failed", () => {
      const view = featureCardView(input({ detail: detailOf("error") }));

      expect(view?.detail).toEqual({
        label: t("layers.tryAgain"),
        busy: false,
        shown: false,
      });
      expect(view?.note).toBe(t("layers.card.areaFailed"));
    });
  });
});
