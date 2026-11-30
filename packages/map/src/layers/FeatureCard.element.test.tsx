// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createFormatterRegistry,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider } from "../services";
import { FeatureCard } from "./FeatureCard";
import { FeatureCardElement } from "./FeatureCardElement";
import { FeatureChoices } from "./FeatureChoices";
import { FeatureChoicesElement } from "./FeatureChoicesElement";
import {
  type DataLayerState,
  type DataLayers,
  type DetailState,
  type SelectedFeature,
  useDataLayers,
} from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const formatters = createFormatterRegistry();

const alert: SelectedFeature = {
  layer: { definition: SAMPLE_ALERT_LAYER } as DataLayerState,
  feature: samplePoint("a", { title: "Alert A", level: "Red" }),
};
const gauge: SelectedFeature = {
  layer: { definition: SAMPLE_IDENTIFY_LAYER } as DataLayerState,
  feature: samplePoint("b", { title: "Gauge 5" }),
};

function fakeLayers(
  state: {
    detail?: DetailState | null;
    choices?: readonly SelectedFeature[] | null;
  } = {},
) {
  const calls = {
    hideDetail: vi.fn(),
    showDetail: vi.fn(),
    select: vi.fn(),
    backToChoices: vi.fn(),
  };
  const layers = {
    now: () => NOW,
    detail: null,
    choices: null,
    ...state,
    ...calls,
  };
  return { layers: layers as unknown as DataLayers, calls };
}

function renderWith(ui: React.ReactElement) {
  return render(
    <ServicesProvider services={createFakeServices()}>{ui}</ServicesProvider>,
  );
}

describe("the feature card, drawn by its private element", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("draws one element and nothing else of its own, with the host that adds no box", () => {
    const { layers } = fakeLayers();
    const { container } = renderWith(
      <FeatureCard
        layers={layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );

    const host = container.firstElementChild;
    expect(host?.localName).toMatch(/^mapcairn-feature-card-\d+$/);
    expect(host?.className).toBeTruthy();
    expect(host?.firstElementChild).toBe(screen.getByTestId("feature-card"));
  });

  it("closes by hiding the affected area and then clearing the selection of its layer", () => {
    const { layers, calls } = fakeLayers();
    renderWith(
      <FeatureCard
        layers={layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );

    screen.getByTestId("feature-card-close").click();

    expect(calls.hideDetail).toHaveBeenCalledOnce();
    expect(calls.select).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_ALERT_LAYER.id,
      null,
    );
    expect(calls.hideDetail.mock.invocationCallOrder[0]).toBeLessThan(
      calls.select.mock.invocationCallOrder[0] as number,
    );
  });

  it("shows the feature on the map through the callback it was given", () => {
    const { layers } = fakeLayers();
    const onShowOnMap = vi.fn();
    renderWith(
      <FeatureCard
        layers={layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={onShowOnMap}
      />,
    );

    screen.getByTestId("feature-card-show").click();

    expect(onShowOnMap).toHaveBeenCalledOnce();
  });

  it("goes back to the list, with focus, only when it was opened from one", () => {
    const none = fakeLayers();
    const { unmount } = renderWith(
      <FeatureCard
        layers={none.layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );
    expect(screen.queryByTestId("feature-card-back")).toBeNull();
    unmount();

    const some = fakeLayers({ choices: [alert, gauge] });
    renderWith(
      <FeatureCard
        layers={some.layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );
    screen.getByTestId("feature-card-back").click();

    expect(some.calls.backToChoices).toHaveBeenCalledExactlyOnceWith({
      focus: true,
    });
  });

  it("asks for the affected area of this feature, and hides it once it is shown", () => {
    const shown: DetailState = {
      layerId: SAMPLE_ALERT_LAYER.id,
      featureId: "a",
      status: "shown",
      shapes: [],
    };
    const idle = fakeLayers();
    const first = renderWith(
      <FeatureCard
        layers={idle.layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );
    screen.getByTestId("feature-card-detail").click();
    expect(idle.calls.showDetail).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_ALERT_LAYER.id,
      "a",
    );
    expect(idle.calls.hideDetail).not.toHaveBeenCalled();
    first.unmount();

    const open = fakeLayers({ detail: shown });
    renderWith(
      <FeatureCard
        layers={open.layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );
    screen.getByTestId("feature-card-detail").click();
    expect(open.calls.hideDetail).toHaveBeenCalledOnce();
    expect(open.calls.showDetail).not.toHaveBeenCalled();
  });

  it("ignores the affected area of another feature", () => {
    const { layers } = fakeLayers({
      detail: {
        layerId: SAMPLE_ALERT_LAYER.id,
        featureId: "other",
        status: "loading",
        shapes: [],
      },
    });
    renderWith(
      <FeatureCard
        layers={layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );

    expect(
      screen.getByTestId("feature-card-detail").hasAttribute("aria-busy"),
    ).toBe(false);
  });

  it("hands the heading to the ref it was given, at the level it was given, and again when the level changes", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { layers } = fakeLayers();
    const view = (level: 3 | 4) => (
      <ServicesProvider services={createFakeServices()}>
        <FeatureCard
          layers={layers}
          selected={alert}
          formatters={formatters}
          headingLevel={level}
          headingRef={headingRef}
          onShowOnMap={() => {}}
        />
      </ServicesProvider>
    );
    const { rerender } = render(view(4));

    expect(headingRef.current).toBe(screen.getByTestId("feature-card-heading"));
    expect(headingRef.current?.localName).toBe("h4");

    rerender(view(3));

    expect(headingRef.current).toBe(screen.getByTestId("feature-card-heading"));
    expect(headingRef.current?.localName).toBe("h3");
  });

  it("names the card by its own heading, and keeps two cards' ids apart", () => {
    const { layers } = fakeLayers();
    renderWith(
      <>
        <FeatureCard
          layers={layers}
          selected={alert}
          formatters={formatters}
          headingLevel={4}
          onShowOnMap={() => {}}
        />
        <FeatureCard
          layers={layers}
          selected={alert}
          formatters={formatters}
          headingLevel={4}
          onShowOnMap={() => {}}
        />
      </>,
    );

    const headings = screen.getAllByTestId("feature-card-heading");
    const cards = screen.getAllByTestId("feature-card");
    expect(headings[0]?.id).not.toBe(headings[1]?.id);
    expect(cards[0]?.getAttribute("aria-labelledby")).toBe(headings[0]?.id);
    expect(cards[1]?.getAttribute("aria-labelledby")).toBe(headings[1]?.id);
  });

  it("draws nothing before the elements have loaded", () => {
    const { layers } = fakeLayers();
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    const { container } = renderWith(
      <FeatureCard
        layers={layers}
        selected={alert}
        formatters={formatters}
        headingLevel={4}
        onShowOnMap={() => {}}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("depends on a clock that the layers hook keeps the same function between renders, so the memo holds in the app", () => {
    const clocks: (() => number)[] = [];
    let bump: () => void = () => {};
    function Harness() {
      const [, setCount] = useState(0);
      bump = () => setCount((count) => count + 1);
      clocks.push(useDataLayers({}).now);
      return null;
    }
    renderWith(<Harness />);

    act(() => bump());

    expect(clocks.length).toBeGreaterThan(1);
    expect(new Set(clocks).size).toBe(1);
  });

  it("draws the element again only when what the card says changes, not on every commit", () => {
    const draw = vi.spyOn(
      FeatureCardElement.prototype as unknown as { render(): unknown },
      "render",
    );
    const { layers } = fakeLayers();
    let bump: () => void = () => {};
    function Parent() {
      const [, setCount] = useState(0);
      bump = () => setCount((count) => count + 1);
      return (
        <FeatureCard
          layers={layers}
          selected={alert}
          formatters={formatters}
          headingLevel={4}
          onShowOnMap={() => {}}
        />
      );
    }
    renderWith(<Parent />);
    const drawn = draw.mock.calls.length;
    expect(drawn).toBeGreaterThan(0);

    act(() => bump());
    act(() => bump());

    expect(draw.mock.calls.length).toBe(drawn);
  });
});

describe("the feature choices list, drawn by its private element", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const list = (layers: DataLayers, level: 3 | 4 = 4) => (
    <FeatureChoices
      layers={layers}
      choices={[alert, gauge]}
      formatters={formatters}
      headingLevel={level}
    />
  );

  it("opens the card of the row chosen, with focus and keeping the list to go back to", () => {
    const { layers, calls } = fakeLayers();
    renderWith(list(layers));

    const rows = screen.getAllByTestId("feature-choices-row");
    rows[1]?.click();

    expect(calls.select).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_IDENTIFY_LAYER.id,
      "b",
      { focus: true, keepChoices: true },
    );
    rows[0]?.click();
    expect(calls.select).toHaveBeenLastCalledWith(SAMPLE_ALERT_LAYER.id, "a", {
      focus: true,
      keepChoices: true,
    });
  });

  it("closes by clearing the selection of the first feature's layer", () => {
    const { layers, calls } = fakeLayers();
    renderWith(list(layers));

    screen.getByTestId("feature-choices-close").click();

    expect(calls.select).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_ALERT_LAYER.id,
      null,
    );
  });

  it("closes without selecting anything when it has no features", () => {
    const { layers, calls } = fakeLayers();
    renderWith(
      <FeatureChoices
        layers={layers}
        choices={[]}
        formatters={formatters}
        headingLevel={4}
      />,
    );

    screen.getByTestId("feature-choices-close").click();

    expect(calls.select).not.toHaveBeenCalled();
  });

  it("hands the heading to the ref it was given, and draws one element", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { layers } = fakeLayers();
    const { container } = renderWith(
      <FeatureChoices
        layers={layers}
        choices={[alert, gauge]}
        formatters={formatters}
        headingLevel={5}
        headingRef={headingRef}
      />,
    );

    expect(container.firstElementChild?.localName).toMatch(
      /^mapcairn-feature-choices-\d+$/,
    );
    expect(headingRef.current).toBe(
      screen.getByTestId("feature-choices-heading"),
    );
    expect(headingRef.current?.localName).toBe("h5");
    expect(
      screen.getByTestId("feature-choices").getAttribute("aria-labelledby"),
    ).toBe(headingRef.current?.id);
  });

  it("draws nothing before the elements have loaded", () => {
    const { layers } = fakeLayers();
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    const { container } = renderWith(list(layers));

    expect(container).toBeEmptyDOMElement();
  });

  it("draws the element again only when what the list says changes", () => {
    const draw = vi.spyOn(
      FeatureChoicesElement.prototype as unknown as { render(): unknown },
      "render",
    );
    const { layers } = fakeLayers();
    const choices = [alert, gauge];
    let bump: () => void = () => {};
    function Parent() {
      const [, setCount] = useState(0);
      bump = () => setCount((count) => count + 1);
      return (
        <FeatureChoices
          layers={layers}
          choices={choices}
          formatters={formatters}
          headingLevel={4}
        />
      );
    }
    renderWith(<Parent />);
    const drawn = draw.mock.calls.length;

    act(() => bump());
    act(() => bump());

    expect(draw.mock.calls.length).toBe(drawn);
  });
});
