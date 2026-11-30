// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  type FeedLayerDefinition,
  SAMPLE_ALERT_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import { mirroredInRtl } from "../ui/Icon/Icon.css";
import type { FeatureCardElement } from "./FeatureCardElement";
import { type FeatureCardView, featureCardView } from "./featureCardView";
import { hatchPrefix } from "./glyphGeometry";
import * as styles from "./Layers.css";

const tags = definePrivateElements();
const messages = new FakeMessageCatalogue();

const WITH_LINK: FeedLayerDefinition = {
  ...SAMPLE_ALERT_LAYER,
  card: {
    ...SAMPLE_ALERT_LAYER.card,
    link: { field: "more", label: "More about this" },
  },
};

function viewOf(
  overrides: Partial<Parameters<typeof featureCardView>[0]> = {},
  fields: Record<string, string | number | null> = {},
): FeatureCardView {
  const view = featureCardView({
    definition: SAMPLE_ALERT_LAYER,
    feature: samplePoint("a", {
      title: "Alert A",
      level: "Red",
      severity: "Severe",
      ...fields,
    }),
    formatters: createFormatterRegistry(),
    messages,
    now: () => Date.UTC(2026, 10, 9, 12),
    detail: null,
    hasChoices: false,
    ...overrides,
  });
  if (view === null) {
    throw new Error("Expected a card.");
  }
  return view;
}

interface CardProperties {
  readonly view?: FeatureCardView | null;
  readonly level?: 3 | 4 | 5 | 6;
  readonly headingId?: string;
}

let made = 0;

async function mountCard(
  properties: CardProperties = {},
): Promise<FeatureCardElement> {
  made += 1;
  const element = document.createElement(
    tags.featureCard,
  ) as FeatureCardElement;
  element.headingId = properties.headingId ?? `card-heading-${made}`;
  element.headingLevel = properties.level ?? 4;
  element.view = properties.view === undefined ? viewOf() : properties.view;
  return mountElement(element);
}

describe("the private feature card element", () => {
  afterEach(unmountElements);

  it("is an article named by its heading, drawn in the light DOM with its test id and no style", async () => {
    const element = await mountCard();

    const card = screen.getByTestId("feature-card");
    expect(card.localName).toBe("article");
    expect(card.parentElement).toBe(element);
    expect(card.className).toBe(styles.card);
    expect(screen.getByRole("article", { name: "Alert A" })).toBe(card);
    expect(element.shadowRoot).toBeNull();
    expect(element.querySelector("[style]")).toBeNull();
  });

  it("names the card by a heading that script can focus but the tab key skips, at the level it was given", async () => {
    for (const level of [3, 4, 5, 6] as const) {
      const element = await mountCard({ level });
      const heading = within(element).getByRole("heading", { level });

      expect(heading.getAttribute("tabindex")).toBe("-1");
      expect(heading.dataset.testid).toBe("feature-card-heading");
      expect(heading.className).toBe(styles.cardHeading);
      expect(heading.textContent).toBe("Alert A");
      expect(heading.id).toBe(element.headingId);
      expect(element.heading).toBe(heading);
      heading.focus();
      expect(document.activeElement).toBe(heading);
    }
  });

  it("draws a different level when the level is set again", async () => {
    const element = await mountCard({ level: 4 });

    element.headingLevel = 5;
    await element.updateComplete;

    expect(within(element).queryByRole("heading", { level: 4 })).toBeNull();
    expect(element.heading?.localName).toBe("h5");
  });

  it("keeps the title in its own text direction", async () => {
    const element = await mountCard({
      view: viewOf({}, { title: "שלום" }),
    });

    expect(element.heading?.querySelector("bdi")?.textContent).toBe("שלום");
  });

  it("says the layer's name, the lines, the class line with its glyph and the disclaimer", async () => {
    const view = viewOf();
    const element = await mountCard({ view });

    expect(within(element).getByText("Sample alerts")).toBeTruthy();
    expect(view.lines.length).toBeGreaterThan(0);
    expect(
      [...element.querySelectorAll(`p.${styles.cardLine}`)].map(
        (line) => line.textContent,
      ),
    ).toEqual(view.lines);
    const level = screen.getByTestId("feature-card-class");
    expect(level.textContent).toBe(view.classLine?.text);
    expect(level.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(screen.getByTestId("feature-card-disclaimer").textContent).toContain(
      SAMPLE_ALERT_LAYER.disclaimer,
    );
    expect(
      screen.getByTestId("feature-card-disclaimer").querySelector("svg"),
    ).not.toBeNull();
  });

  it("leaves out the class line, the disclaimer, the link and the note when the view has none", async () => {
    const view: FeatureCardView = {
      ...viewOf(),
      classLine: null,
      disclaimer: null,
      link: null,
      detail: null,
      note: null,
    };
    await mountCard({ view });

    expect(screen.queryByTestId("feature-card-class")).toBeNull();
    expect(screen.queryByTestId("feature-card-disclaimer")).toBeNull();
    expect(screen.queryByTestId("feature-card-link")).toBeNull();
    expect(screen.queryByTestId("feature-card-detail")).toBeNull();
    expect(screen.queryByTestId("feature-card-back")).toBeNull();
  });

  it("draws nothing without a view, and draws the card once it has one", async () => {
    const element = await mountCard({ view: null });
    expect(screen.queryByTestId("feature-card")).toBeNull();

    element.view = viewOf();
    await element.updateComplete;

    expect(screen.getByTestId("feature-card")).toBeTruthy();
  });

  describe("the buttons", () => {
    it("close the card, in a compact icon button named by the view", async () => {
      const view = viewOf();
      const element = await mountCard({ view });
      const close = vi.fn();
      element.close = close;

      const button = screen.getByRole("button", { name: view.close });
      expect(button.dataset.testid).toBe("feature-card-close");
      button.click();

      expect(close).toHaveBeenCalledOnce();
    });

    it("show the feature on the map", async () => {
      const view = viewOf();
      const element = await mountCard({ view });
      const showOnMap = vi.fn();
      element.showOnMap = showOnMap;

      screen.getByRole("button", { name: view.showOnMap }).click();

      expect(showOnMap).toHaveBeenCalledOnce();
      expect(screen.getByTestId("feature-card-show")).toBeTruthy();
    });

    it("go back to the list only when the card was opened from one, with an arrow that flips in right-to-left text", async () => {
      const view = viewOf({ hasChoices: true });
      const element = await mountCard({ view });
      const back = vi.fn();
      element.back = back;

      const button = screen.getByTestId("feature-card-back");
      expect(button.textContent?.trim()).toBe(view.back);
      expect(button.querySelector("svg")?.getAttribute("class")).toContain(
        mirroredInRtl,
      );
      button.click();

      expect(back).toHaveBeenCalledOnce();
    });

    it("show or hide the affected area, which the parent decides, and show it busy while it loads", async () => {
      const view = viewOf({
        detail: {
          layerId: SAMPLE_ALERT_LAYER.id,
          featureId: "a",
          status: "loading",
          shapes: [],
        },
      });
      const element = await mountCard({ view });
      const toggleDetail = vi.fn();
      element.toggleDetail = toggleDetail;

      const button = screen.getByTestId("feature-card-detail");
      expect(button.getAttribute("aria-busy")).toBe("true");
      expect(button.textContent?.trim()).toBe(view.detail?.label);
      button.click();

      expect(toggleDetail).not.toHaveBeenCalled();

      element.view = viewOf();
      await element.updateComplete;
      const idle = screen.getByTestId("feature-card-detail");
      expect(idle.hasAttribute("aria-busy")).toBe(false);
      idle.click();
      expect(toggleDetail).toHaveBeenCalledOnce();
    });

    it("do nothing, and do not throw, when the parent has set no callback", async () => {
      await mountCard({ view: viewOf({ hasChoices: true }) });

      expect(() => {
        for (const id of [
          "feature-card-close",
          "feature-card-back",
          "feature-card-show",
          "feature-card-detail",
        ]) {
          screen.getByTestId(id).click();
        }
      }).not.toThrow();
    });

    it("say what the affected area costs, or that it failed", async () => {
      const view = viewOf();
      const element = await mountCard({ view });

      expect(element.textContent).toContain(view.note);

      element.view = viewOf({
        detail: {
          layerId: SAMPLE_ALERT_LAYER.id,
          featureId: "a",
          status: "error",
          shapes: [],
        },
      });
      await element.updateComplete;
      expect(element.textContent).toContain(element.view?.note);
    });
  });

  describe("the provider's link", () => {
    const linkOf = async (address: unknown) => {
      await mountCard({
        view: viewOf({ definition: WITH_LINK }, { more: address as string }),
      });
      return screen.queryByTestId("feature-card-link");
    };

    it("opens in a new tab, safely, and says so to a screen reader", async () => {
      const link = await linkOf("https://example.test/gauge");

      expect(link?.getAttribute("href")).toBe("https://example.test/gauge");
      expect(link?.getAttribute("target")).toBe("_blank");
      expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link?.textContent).toContain("More about this");
      expect(link?.textContent).toContain(
        messages.t("layers.card.opensInNewTab", {}),
      );
    });

    it.each([
      ["http", "http://example.test/"],
      ["a script", "javascript:alert(1)"],
      ["a data address", "data:text/html,x"],
      ["a relative path", "/gauge"],
      ["nothing", ""],
    ])("is not drawn for %s", async (_why, address) => {
      expect(await linkOf(address)).toBeNull();
    });
  });

  describe("a hatched class glyph", () => {
    const hatched: FeatureCardView["classLine"] = {
      glyph: { kind: "shape", swatch: "area", colour: "blue", pattern: "dots" },
      text: "Dense",
    };

    it("takes its pattern id from the card's heading id, and finds it", async () => {
      const element = await mountCard({
        view: { ...viewOf(), classLine: hatched },
        headingId: ":r7:",
      });

      const pattern = element.querySelector("pattern");
      expect(pattern?.id.startsWith(hatchPrefix(":r7:"))).toBe(true);
      expect(
        element.querySelector("[data-part='hatch']")?.getAttribute("fill"),
      ).toBe(`url(#${pattern?.id})`);
    });

    it("keeps the ids of two cards on one page apart", async () => {
      const first = await mountCard({
        view: { ...viewOf(), classLine: hatched },
      });
      const second = await mountCard({
        view: { ...viewOf(), classLine: hatched },
      });

      expect(first.querySelector("pattern")?.id).not.toBe(
        second.querySelector("pattern")?.id,
      );
    });
  });

  it("is defined once however often it is asked, under a numbered name", () => {
    expect(definePrivateElements().featureCard).toBe(tags.featureCard);
    expect(tags.featureCard).toMatch(/^mapcairn-feature-card-\d+$/);
  });
});
