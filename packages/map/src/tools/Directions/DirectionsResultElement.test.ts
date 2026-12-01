// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import * as styles from "./Directions.css";
import type { DirectionsResultElement } from "./DirectionsResultElement";
import type { ResultContent } from "./directionsContent";

const tags = definePrivateElements();

const ROUTE: ResultContent = {
  kind: "route",
  figures: {
    template: "{distance}, {duration}",
    slots: { distance: "12 km", duration: "9 min" },
  },
  summary: "Driving route through 2 stops.",
  legs: null,
};

const ROUTE_WITH_LEGS: ResultContent = {
  ...ROUTE,
  legs: {
    label: "Legs",
    items: [
      {
        template: "A to B: {distance}, {duration}",
        slots: { distance: "5 km", duration: "4 min" },
      },
      {
        template: "B to C: {distance}, {duration}",
        slots: { distance: "7 km", duration: "5 min" },
      },
    ],
  },
};

const AREA: ResultContent = {
  kind: "area",
  figures: {
    template: "{minutes} driving",
    slots: { minutes: "10 min" },
  },
  reach: {
    template: "Reaches an area of {area} from stop A.",
    slots: { area: "42 km²" },
  },
};

async function mountResult(
  content: ResultContent,
): Promise<DirectionsResultElement> {
  const element = document.createElement(
    tags.directionsResult,
  ) as DirectionsResultElement;
  element.content = content;
  return mountElement(element);
}

describe("the private directions result element", () => {
  afterEach(unmountElements);

  it("draws a route's figures with each figure in an isolate, and how it was found", async () => {
    const element = await mountResult(ROUTE);

    const card = screen.getByTestId("directions-result");
    expect(card.parentElement).toBe(element);
    expect(card.className).toBe(styles.result);
    const figures = within(card).getByTestId("directions-figures");
    expect(figures.localName).toBe("p");
    expect(figures.className).toBe(styles.figures);
    expect(figures.textContent).toBe("12 km, 9 min");
    expect(
      [...figures.querySelectorAll("bdi")].map((node) => node.textContent),
    ).toEqual(["12 km", "9 min"]);
    const summary = within(card).getByText("Driving route through 2 stops.");
    expect(summary.className).toBe(styles.hint);
    expect(within(card).queryByRole("list")).toBeNull();
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("lists the legs of a route through more than two stops, named by the list's label", async () => {
    await mountResult(ROUTE_WITH_LEGS);

    const list = screen.getByRole("list", { name: "Legs" });
    expect(list.localName).toBe("ol");
    expect(list.className).toBe(styles.legList);
    const legs = within(list).getAllByTestId("directions-leg");
    expect(legs.map((leg) => leg.textContent)).toEqual([
      "A to B: 5 km, 4 min",
      "B to C: 7 km, 5 min",
    ]);
    expect(legs[1]?.querySelectorAll("bdi")).toHaveLength(2);
  });

  it("draws an area's minutes and its size, and names the size's wrapper for the specs", async () => {
    await mountResult(AREA);

    const card = screen.getByTestId("directions-result");
    expect(screen.getByTestId("directions-figures").textContent).toBe(
      "10 min driving",
    );
    const area = within(card).getByTestId("directions-area");
    expect(area.localName).toBe("span");
    expect(area.textContent).toBe("42 km²");
    expect(area.querySelector("bdi")?.textContent).toBe("42 km²");
    expect(card.textContent).toContain(
      "Reaches an area of 42 km² from stop A.",
    );
    expect(within(card).queryByRole("list")).toBeNull();
    expect(screen.getAllByTestId("directions-area")).toHaveLength(1);
  });

  it("drops the isolate controls a right-to-left catalogue writes around a slot, and leaves a missing slot as written", async () => {
    await mountResult({
      kind: "area",
      figures: { template: "x ⁨{minutes}⁩ y {gone}", slots: { minutes: "5" } },
      reach: { template: "{area}", slots: { area: "1" } },
    });

    expect(screen.getByTestId("directions-figures").textContent).toBe(
      "x 5 y {gone}",
    );
  });

  it("writes text as text, never as markup", async () => {
    await mountResult({
      kind: "route",
      figures: { template: "{distance}", slots: { distance: "<b>1</b>" } },
      summary: "<i>x</i>",
      legs: null,
    });

    const card = screen.getByTestId("directions-result");
    expect(card.querySelector("b")).toBeNull();
    expect(card.querySelector("i")).toBeNull();
    expect(card.textContent).toContain("<b>1</b>");
    expect(card.textContent).toContain("<i>x</i>");
  });

  it("draws again when its content changes, from a route to an area and back", async () => {
    const element = await mountResult(ROUTE);
    expect(screen.queryByTestId("directions-area")).toBeNull();

    element.content = AREA;
    await element.updateComplete;
    expect(screen.getByTestId("directions-area")).toBeInTheDocument();
    expect(screen.queryByText("Driving route through 2 stops.")).toBeNull();

    element.content = ROUTE_WITH_LEGS;
    await element.updateComplete;
    expect(screen.queryByTestId("directions-area")).toBeNull();
    expect(screen.getAllByTestId("directions-leg")).toHaveLength(2);
  });
});
