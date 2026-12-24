// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import * as styles from "./Directions.css";
import type { DirectionsStopsElement } from "./DirectionsStopsElement";
import type { StopRowContent, StopsContent } from "./directionsContent";

const tags = definePrivateElements();

const row = (
  id: string,
  letter: string,
  overrides: Partial<StopRowContent> = {},
): StopRowContent => ({
  id,
  letter,
  prefix: `Stop ${letter}:`,
  name: { text: `Place ${letter}`, figure: false },
  moveUp: { label: `Move stop ${letter} up`, disabled: false },
  moveDown: { label: `Move stop ${letter} down`, disabled: false },
  remove: { label: `Remove stop ${letter}` },
  ...overrides,
});

const CONTENT: StopsContent = {
  heading: "Stops",
  hint: "Tap the map to add a stop.",
  rows: [
    row("a", "A", { moveUp: { label: "Move stop A up", disabled: true } }),
    row("b", "B", {
      name: { text: "-26.20410, 28.04730", figure: true },
      moveDown: { label: "Move stop B down", disabled: true },
    }),
  ],
  addAtCenter: "Add stop at map center",
  addPin: "Add dropped pin",
  full: false,
  fullHint: null,
};

interface Callbacks {
  addAtCenter: () => void;
  addPin: () => void;
  moveStop: (id: string, by: -1 | 1) => void;
  removeStop: (id: string) => void;
}

function callbacks(): Callbacks {
  return {
    addAtCenter: vi.fn(),
    addPin: vi.fn(),
    moveStop: vi.fn(),
    removeStop: vi.fn(),
  };
}

async function mountStops(
  content: StopsContent = CONTENT,
  handlers: Callbacks = callbacks(),
  level: 3 | 4 = 3,
): Promise<DirectionsStopsElement> {
  const element = document.createElement(
    tags.directionsStops,
  ) as DirectionsStopsElement;
  element.headingId = "stops-heading";
  element.headingLevel = level;
  element.content = content;
  Object.assign(element, handlers);
  return mountElement(element);
}

describe("the private directions stops element", () => {
  afterEach(unmountElements);

  it("keeps the focus on Move down and on Move up when the row moves", async () => {
    const [a, b, c] = [row("a", "A"), row("b", "B"), row("c", "C")];
    const element = await mountStops({ ...CONTENT, rows: [a, b, c] });
    const down = screen.getByRole("button", { name: "Move stop A down" });
    down.focus();
    element.content = { ...CONTENT, rows: [b, a, c] };
    await element.updateComplete;
    expect(document.activeElement).toBe(down);

    const up = screen.getByRole("button", { name: "Move stop A up" });
    up.focus();
    element.content = { ...CONTENT, rows: [a, b, c] };
    await element.updateComplete;
    expect(document.activeElement).toBe(up);
  });

  it("leaves the focus to its parent when the stop it was on is removed", async () => {
    const element = await mountStops();
    screen.getByRole("button", { name: "Remove stop A" }).focus();
    element.content = { ...CONTENT, rows: [row("b", "B")] };
    await element.updateComplete;
    expect(element.contains(document.activeElement)).toBe(false);
  });

  it("is a group named by its heading, drawn in the light DOM", async () => {
    const element = await mountStops();

    const group = screen.getByRole("region", { name: "Stops" });
    expect(group.localName).toBe("section");
    expect(group.className).toBe(styles.group);
    expect(group.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
    expect(screen.getByText("Tap the map to add a stop.").className).toBe(
      styles.hint,
    );
  });

  it("draws a heading at the level it is given that can take script focus but is not a tab stop", async () => {
    const element = await mountStops(CONTENT, callbacks(), 4);

    const heading = screen.getByRole("heading", { level: 4, name: "Stops" });
    expect(heading.id).toBe("stops-heading");
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(heading.className).toBe(styles.groupHeading);
    expect(element.heading).toBe(heading);
  });

  it("draws the heading again at another level, and the group stays named by it", async () => {
    const element = await mountStops();
    element.headingLevel = 4;
    await element.updateComplete;

    expect(screen.getByRole("heading", { level: 4 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(screen.getByRole("region", { name: "Stops" })).toBeInTheDocument();
  });

  it("draws one row for each stop, with its letter hidden from a screen reader and its prefix read instead", async () => {
    await mountStops();

    const list = screen.getByTestId("directions-stops");
    expect(list.localName).toBe("ol");
    const rows = within(list).getAllByTestId("directions-stop-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.className).toBe(styles.stopRow);
    const badge = rows[0]?.querySelector(`.${styles.badge}`);
    expect(badge?.textContent).toBe("A");
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(rows[0]?.querySelector(`.${styles.stopName}`)?.textContent).toBe(
      "Stop A: Place A",
    );
    expect(rows[0]?.textContent).toBe("AStop A: Place A");
  });

  it("isolates each name, and keeps a coordinate in order left to right", async () => {
    await mountStops();

    const [named, coordinates] = screen
      .getAllByTestId("directions-stop-row")
      .map((item) => item.querySelector("bdi"));
    expect(named?.textContent).toBe("Place A");
    expect(named?.hasAttribute("dir")).toBe(false);
    expect(coordinates?.getAttribute("dir")).toBe("ltr");
    expect(coordinates?.getAttribute("translate")).toBe("no");
  });

  it("draws no list while there are no stops", async () => {
    await mountStops({ ...CONTENT, rows: [] });

    expect(screen.queryByTestId("directions-stops")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("names each button of a row for its stop and calls back with the stop's id", async () => {
    const handlers = callbacks();
    await mountStops(CONTENT, handlers);

    fireEvent.click(screen.getByRole("button", { name: "Move stop B up" }));
    fireEvent.click(screen.getByRole("button", { name: "Move stop A down" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove stop B" }));

    expect(handlers.moveStop).toHaveBeenNthCalledWith(1, "b", -1);
    expect(handlers.moveStop).toHaveBeenNthCalledWith(2, "a", 1);
    expect(handlers.removeStop).toHaveBeenCalledExactlyOnceWith("b");
    expect(
      screen
        .getAllByTestId("directions-remove")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Remove stop A", "Remove stop B"]);
  });

  it("keeps a button that cannot move a stop focusable, marked disabled, and does nothing when it is pressed", async () => {
    const handlers = callbacks();
    await mountStops(CONTENT, handlers);

    const first = screen.getByRole("button", { name: "Move stop A up" });
    const last = screen.getByRole("button", { name: "Move stop B down" });
    expect(first.getAttribute("aria-disabled")).toBe("true");
    expect(last.getAttribute("aria-disabled")).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Move stop A down" })
        .hasAttribute("aria-disabled"),
    ).toBe(false);
    fireEvent.click(first);
    fireEvent.click(last);
    expect(handlers.moveStop).not.toHaveBeenCalled();
  });

  it("reads the callbacks it is given last, so a parent can replace them", async () => {
    const element = await mountStops();
    const later = vi.fn();
    element.removeStop = later;

    fireEvent.click(screen.getByRole("button", { name: "Remove stop A" }));

    expect(later).toHaveBeenCalledExactlyOnceWith("a");
  });

  it("adds a stop at the map center, and the dropped pin when there is one", async () => {
    const handlers = callbacks();
    await mountStops(CONTENT, handlers);

    const center = screen.getByTestId("directions-add-center");
    expect(center.textContent).toContain("Add stop at map center");
    fireEvent.click(center);
    const pin = screen.getByTestId("directions-add-pin");
    expect(pin.textContent).toContain("Add dropped pin");
    fireEvent.click(pin);

    expect(handlers.addAtCenter).toHaveBeenCalledOnce();
    expect(handlers.addPin).toHaveBeenCalledOnce();
  });

  it("offers no dropped pin when there is none", async () => {
    await mountStops({ ...CONTENT, addPin: null });

    expect(screen.queryByTestId("directions-add-pin")).toBeNull();
    expect(screen.getByTestId("directions-add-center")).toBeInTheDocument();
  });

  it("disables both adding buttons while the list is full, says why, and does nothing when one is pressed", async () => {
    const handlers = callbacks();
    await mountStops(
      { ...CONTENT, full: true, fullHint: "You can add up to 6 stops." },
      handlers,
    );

    const center = screen.getByTestId("directions-add-center");
    const pin = screen.getByTestId("directions-add-pin");
    expect(center.getAttribute("aria-disabled")).toBe("true");
    expect(pin.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("You can add up to 6 stops.")).toBeInTheDocument();
    fireEvent.click(center);
    fireEvent.click(pin);
    expect(handlers.addAtCenter).not.toHaveBeenCalled();
    expect(handlers.addPin).not.toHaveBeenCalled();
  });

  it("says nothing about being full, and leaves the buttons enabled, while it is not", async () => {
    await mountStops();

    expect(
      screen.getByTestId("directions-add-center").hasAttribute("aria-disabled"),
    ).toBe(false);
    expect(screen.queryByText(/You can add/)).toBeNull();
  });

  it("keeps a row's nodes when the stops change order", async () => {
    const element = await mountStops();
    const [firstRow] = screen.getAllByTestId("directions-stop-row");

    const [a, b] = CONTENT.rows;
    element.content = {
      ...CONTENT,
      rows: [b as StopRowContent, a as StopRowContent],
    };
    await element.updateComplete;

    const rows = screen.getAllByTestId("directions-stop-row");
    expect(rows[1]).toBe(firstRow);
  });

  it("draws a stop that is added and drops one that is removed", async () => {
    const element = await mountStops();

    element.content = { ...CONTENT, rows: [row("c", "C")] };
    await element.updateComplete;

    const rows = screen.getAllByTestId("directions-stop-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("Place C");
  });
});
