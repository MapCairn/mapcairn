// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  formatMessage,
  type Message,
  type SearchResult,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import {
  BICYCLE_ICON,
  CAR_ICON,
  FOOTPRINTS_ICON,
  PATH_ICON,
  TRASH_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { button } from "../../ui/Button/Button.css";
import * as segmented from "../../ui/SegmentedControl/SegmentedControl.css";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import * as styles from "./Directions.css";
import type { DirectionsPanelElement } from "./DirectionsPanelElement";
import { panelContent, panelStatus, stopsContent } from "./directionsContent";
import type { DirectionsState } from "./directionsSession";
import { placeSearchContent } from "./placeSearchContent";

const tags = definePrivateElements();
const services = createFakeServices();
const messages = services.messages;
const format = (said: Message) => formatMessage(messages, said);

const PARIS = { lat: 48.8566, lng: 2.3522 };
const STOP = { id: "a", position: PARIS, label: "Paris" };
const OTHER = { id: "b", position: PARIS, label: "Berlin" };

const IDLE: DirectionsState = { status: "idle" };
const DONE: DirectionsState = {
  status: "done",
  result: {
    kind: "area",
    mode: "drive",
    minutes: 15,
    origin: PARIS,
    features: [],
    size: 2_500_000,
  },
};
const FAILED: DirectionsState = {
  status: "error",
  request: "route",
  kind: "network",
};

function callbacks() {
  return {
    addAtCentre: vi.fn(),
    addPin: vi.fn(),
    moveStop: vi.fn(),
    removeStop: vi.fn(),
    addStop: vi.fn(),
    getBias: vi.fn(() => undefined),
    setMode: vi.fn(),
    requestRoute: vi.fn(),
    requestArea: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    clear: vi.fn(),
  };
}

interface Setup {
  readonly stops?: readonly (typeof STOP)[];
  readonly state?: DirectionsState;
  readonly search?: boolean;
  readonly full?: boolean;
  readonly reducedMotion?: boolean;
  readonly canFindAreas?: boolean;
}

/** Hands the element what its React part would for these directions. */
function hand(
  element: DirectionsPanelElement,
  {
    stops = [],
    state = IDLE,
    search = true,
    full = false,
    reducedMotion = false,
    canFindAreas = true,
  }: Setup,
): void {
  element.content = panelContent(messages, format, undefined);
  element.stopsWords = stopsContent(messages, stops, { full, hasPin: true });
  element.searchWords = search ? placeSearchContent(messages) : null;
  element.state = state;
  element.status = panelStatus(messages, format, state, "metric");
  element.mode = "walk";
  element.reducedMotion = reducedMotion;
  element.canFindAreas = canFindAreas;
}

async function mountPanel(setup: Setup = {}) {
  const element = document.createElement(
    tags.directionsPanel,
  ) as DirectionsPanelElement;
  element.idPrefix = "p";
  element.headingLevel = 3;
  element.direction = "ltr";
  element.searchProvider = services.search;
  element.messages = messages;
  element.announce = vi.fn();
  const handlers = callbacks();
  Object.assign(element, handlers);
  hand(element, setup);
  await mountElement(element);
  return { element, handlers };
}

async function change(
  element: DirectionsPanelElement,
  setup: Setup,
): Promise<void> {
  hand(element, setup);
  await element.updateComplete;
}

const byId = (id: string) => screen.getByTestId(id);
const queried = (id: string) => screen.queryByTestId(id);

describe("the private directions panel element", () => {
  const scrollIntoView = vi.fn();

  afterEach(() => {
    unmountElements();
    scrollIntoView.mockReset();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  const watchScrolling = () => {
    Element.prototype.scrollIntoView = scrollIntoView;
  };

  it("draws the panel in the light DOM, with its parts in order and no stray text", async () => {
    const { element } = await mountPanel({ search: false });

    const panel = byId("directions-panel");
    expect(panel.parentElement).toBe(element);
    expect(panel.className).toBe(styles.panel);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
    const parts = [...panel.children].map((part) => part.localName);
    expect(parts).toEqual([tags.directionsStops, "section", "div", "section"]);
    const own = [panel, ...panel.querySelectorAll("*")].filter(
      (node) => !node.closest(`${tags.directionsStops},[role="radiogroup"]`),
    );
    const blank = own.flatMap((node) =>
      [...node.childNodes].filter(
        (child) => child.nodeType === 3 && child.textContent?.trim() === "",
      ),
    );
    expect(blank.filter((child) => child.textContent !== "")).toEqual([]);
  });

  it("leaves out the travel time areas, and keeps the rest, when the provider cannot find them", async () => {
    await mountPanel({
      stops: [STOP],
      search: false,
      canFindAreas: false,
    });

    expect(queried("directions-area-actions")).toBeNull();
    expect(queried("directions-note")).toBeNull();
    expect(
      screen.queryByRole("region", {
        name: messages.t("tools.directions.areaHeading", {}),
      }),
    ).toBeNull();
    expect(byId("directions-get-route")).toBeInTheDocument();
    expect(
      [...byId("directions-panel").children].map((part) => part.localName),
    ).toEqual([tags.directionsStops, "section", "div", "div"]);
  });

  it("writes each of its own blocks as text with nothing between the parts", async () => {
    const { element } = await mountPanel({
      stops: [STOP],
      state: FAILED,
      search: false,
    });
    const words = element.content;
    const [, route, status, area, clear] = [
      ...byId("directions-panel").children,
    ];

    expect(area?.textContent).toBe(
      `${words.areaHeading}${words.areaHint}${words.areas.map((option) => option.label).join("")}${words.note}`,
    );
    expect([...(route?.children ?? [])].map((part) => part.localName)).toEqual([
      "h3",
      tags.segmented,
      "div",
      "p",
    ]);
    expect(route?.lastElementChild?.textContent).toBe(words.needTwo);
    expect(route?.querySelector("h3")?.textContent).toBe("Route");
    expect(byId("directions-get-route").textContent).toBe("Get route");
    expect(status?.textContent).toBe(
      `${element.status.kind === "error" ? element.status.error.message : ""}Try again`,
    );
    expect(clear?.textContent).toBe("Clear directions");
  });

  it("names the route group by a heading that is not shown, and the area group by its own", async () => {
    const { element } = await mountPanel();

    const route = screen.getByRole("region", { name: "Route" });
    const heading = screen.getByRole("heading", { name: "Route", level: 3 });
    expect(route).toContainElement(heading);
    expect(heading.id).toBe("p-route");
    expect(heading.className).toBe(visuallyHidden);
    const area = screen.getByRole("region", {
      name: element.content.areaHeading,
    });
    expect(area.querySelector("h3")?.id).toBe("p-area");
    expect(area.querySelector("h3")?.className).toBe(styles.groupHeading);
  });

  it("draws every heading at the level it is given, under ids of its prefix", async () => {
    const { element } = await mountPanel();

    element.headingLevel = 4;
    await element.updateComplete;

    expect(
      screen.getAllByRole("heading", { level: 4 }).map((heading) => heading.id),
    ).toEqual(["p-search", "p-stops", "p-route", "p-area"]);
  });

  it("puts the controls in the order they show: place search, stops, travel mode, Get route, the result, then the travel time areas and Clear", async () => {
    await mountPanel({ stops: [STOP, OTHER], state: DONE });

    const inOrder = [
      "directions-search-input",
      "directions-stops",
      "directions-mode",
      "directions-get-route",
      "directions-status",
      "directions-area-actions",
      "directions-clear",
    ].map(byId);
    inOrder.slice(1).forEach((later, index) => {
      const earlier = inOrder[index] as HTMLElement;
      expect(
        earlier.compareDocumentPosition(later) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        later.dataset.testid,
      ).toBeTruthy();
    });
  });

  it("offers each way of travelling with its own icon, hidden, and reports a choice", async () => {
    const { element, handlers } = await mountPanel();

    const group = screen.getByRole("radiogroup", { name: "Travel mode" });
    expect(group.localName).toBe(tags.segmented);
    expect(group.className).toBe(segmented.group);
    expect(group.dataset.testid).toBe("directions-mode");
    expect(byId("directions-mode-walk")).toBeChecked();
    const icons = ["drive", "walk", "cycle"].map((mode) => {
      const icon = byId(`directions-mode-${mode}`).firstElementChild;
      expect(icon?.className).toBe(segmented.icon);
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      return icon?.querySelector("path")?.getAttribute("d");
    });
    expect(icons).toEqual([
      CAR_ICON.path,
      FOOTPRINTS_ICON.path,
      BICYCLE_ICON.path,
    ]);

    byId("directions-mode-cycle").click();
    expect(handlers.setMode).toHaveBeenCalledExactlyOnceWith("cycle");

    const walk = byId("directions-mode-walk");
    walk.focus();
    await change(element, { stops: [STOP] });
    expect(byId("directions-mode-walk")).toBe(walk);
    expect(walk).toHaveFocus();
  });

  it("follows the page's reading direction in the mode switch", async () => {
    const { element } = await mountPanel();

    element.direction = "rtl";
    await element.updateComplete;

    expect(
      screen.getByRole("radiogroup", { name: "Travel mode" }),
    ).toHaveAttribute("dir", "rtl");
  });

  it("will not ask for a route with fewer than two stops, and says why", async () => {
    const { element, handlers } = await mountPanel({ stops: [STOP] });
    const route = byId("directions-get-route");

    route.click();
    expect(route).toHaveAttribute("aria-disabled", "true");
    expect(handlers.requestRoute).not.toHaveBeenCalled();
    expect(screen.getByText(element.content.needTwo)).toBeInTheDocument();
    expect(route.className).toBe(button({ variant: "primary" }));
    expect(route.querySelector("path")?.getAttribute("d")).toBe(PATH_ICON.path);

    await change(element, { stops: [STOP, OTHER] });
    route.click();
    expect(route).not.toHaveAttribute("aria-disabled");
    expect(handlers.requestRoute).toHaveBeenCalledOnce();
    expect(screen.queryByText(element.content.needTwo)).toBeNull();
  });

  it("will not ask for an area with no stop, and asks for the time pressed once there is one", async () => {
    const { element, handlers } = await mountPanel();

    for (const minutes of [5, 10, 15, 30]) {
      const area = byId(`directions-area-${minutes}`);
      area.click();
      expect(area).toHaveAttribute("aria-disabled", "true");
      expect(area).toHaveAttribute("aria-pressed", "false");
    }
    expect(handlers.requestArea).not.toHaveBeenCalled();

    await change(element, { stops: [STOP] });
    byId("directions-area-10").click();
    expect(handlers.requestArea).toHaveBeenCalledExactlyOnceWith(10);
    expect(byId("directions-area-10")).toHaveAccessibleName(
      element.content.areas[1]?.description ?? "",
    );
    expect(byId("directions-area-10").textContent).toBe(
      element.content.areas[1]?.label,
    );
  });

  it("shows which area is on the map as pressed", async () => {
    await mountPanel({ stops: [STOP], state: DONE });

    expect(byId("directions-area-15")).toHaveAttribute("aria-pressed", "true");
    expect(byId("directions-area-5")).toHaveAttribute("aria-pressed", "false");
  });

  it("marks only the area being found as busy, which a press does not ask again", async () => {
    const { handlers } = await mountPanel({
      stops: [STOP, OTHER],
      state: { status: "loading", request: "area", minutes: 30 },
    });

    byId("directions-area-30").click();
    expect(byId("directions-area-30")).toHaveAttribute("aria-busy", "true");
    expect(byId("directions-area-5")).not.toHaveAttribute("aria-busy");
    expect(byId("directions-get-route")).not.toHaveAttribute("aria-busy");
    expect(handlers.requestArea).not.toHaveBeenCalled();
  });

  it("marks Get route busy while a route is found, and offers Cancel", async () => {
    const { element, handlers } = await mountPanel({
      stops: [STOP, OTHER],
      state: { status: "loading", request: "route" },
    });

    byId("directions-get-route").click();
    expect(byId("directions-get-route")).toHaveAttribute("aria-busy", "true");
    expect(handlers.requestRoute).not.toHaveBeenCalled();
    expect(byId("directions-loading").textContent).toBe("Finding a route...");
    expect(byId("directions-status").textContent).toBe("Finding a route...");
    expect(byId("directions-cancel").className).toBe(
      button({ variant: "quiet" }),
    );
    byId("directions-cancel").click();
    expect(handlers.cancel).toHaveBeenCalledOnce();
    expect(byId("directions-get-route")).toHaveFocus();

    await change(element, { stops: [STOP, OTHER] });
    expect(queried("directions-cancel")).toBeNull();
    expect(queried("directions-loading")).toBeNull();
    expect(byId("directions-status").textContent).toBe("");
  });

  it("hands focus to the area button for an area request that is cancelled or tried again", async () => {
    const { element } = await mountPanel({
      stops: [STOP],
      state: { status: "loading", request: "area", minutes: 15 },
    });
    byId("directions-cancel").click();
    expect(byId("directions-area-15")).toHaveFocus();

    await change(element, {
      stops: [STOP],
      state: { status: "error", request: "area", minutes: 10, kind: "network" },
    });
    byId("directions-retry").click();
    expect(byId("directions-area-10")).toHaveFocus();
  });

  it("shows a failure with its icon, and Try again only where asking again may work", async () => {
    const { element, handlers } = await mountPanel({ state: FAILED });
    const error = byId("directions-error");

    expect(error.className).toBe(styles.group);
    expect(error.querySelector("p")?.className).toBe(styles.statusLine);
    const icon = error.querySelector("svg");
    expect(icon?.classList).toContain(styles.errorIcon);
    expect(icon?.querySelector("path")?.getAttribute("d")).toBe(
      WARNING_ICON.path,
    );
    expect(byId("directions-retry").className).toBe(
      button({ variant: "secondary" }),
    );
    byId("directions-retry").click();
    expect(handlers.retry).toHaveBeenCalledOnce();
    expect(byId("directions-get-route")).toHaveFocus();

    await change(element, {
      state: { status: "error", request: "route", kind: "no-route" },
    });
    expect(byId("directions-error")).toBeInTheDocument();
    expect(queried("directions-retry")).toBeNull();
  });

  it("draws a result with the result element in the status block, and lets it go with the result", async () => {
    const { element } = await mountPanel({ stops: [STOP], state: DONE });

    const host = byId("directions-result").parentElement;
    expect(host?.localName).toBe(tags.directionsResult);
    expect(host?.className).toBe(styles.elementHost);
    expect(host?.parentElement).toBe(byId("directions-status"));

    await change(element, { stops: [STOP] });
    expect(queried("directions-result")).toBeNull();
  });

  it("offers Clear only while there are stops", async () => {
    const { element, handlers } = await mountPanel();
    expect(queried("directions-clear")).toBeNull();

    await change(element, { stops: [STOP] });
    expect(
      byId("directions-clear").querySelector("path")?.getAttribute("d"),
    ).toBe(TRASH_ICON.path);
    byId("directions-clear").click();
    expect(handlers.clear).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Stops" })).toHaveFocus();
  });

  it("hands the stops group's presses on", async () => {
    const { handlers } = await mountPanel({ stops: [STOP, OTHER] });

    byId("directions-add-centre").click();
    byId("directions-add-pin").click();
    screen.getByRole("button", { name: "Move stop B up" }).click();

    expect(handlers.addAtCentre).toHaveBeenCalledOnce();
    expect(handlers.addPin).toHaveBeenCalledOnce();
    expect(handlers.moveStop).toHaveBeenCalledExactlyOnceWith("b", -1);
  });

  it("removes a stop and puts focus on the Stops heading", async () => {
    const { handlers } = await mountPanel({ stops: [STOP] });

    screen.getByRole("button", { name: "Remove stop A" }).click();

    expect(handlers.removeStop).toHaveBeenCalledExactlyOnceWith("a");
    expect(screen.getByRole("heading", { name: "Stops" })).toHaveFocus();
  });

  it("gives the place search its ports, its words and whether the list is full", async () => {
    const place: SearchResult = { id: "n", label: "Nairobi", centre: PARIS };
    services.fakes.search.setDefaultResults([place]);
    const { element, handlers } = await mountPanel();
    const input = byId("directions-search-input");

    fireEvent.input(input, { target: { value: "Nairobi" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    const result = await screen.findByTestId("directions-search-result");
    expect(handlers.getBias).toHaveBeenCalledOnce();

    result.click();
    expect(handlers.addStop).toHaveBeenCalledExactlyOnceWith(PARIS, "Nairobi");

    await change(element, { full: true });
    expect(byId("directions-search-submit")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(
      byId("directions-search-input").closest("section")?.parentElement
        ?.localName,
    ).toBe(tags.placeSearch);
  });

  it("keeps the typed search through other changes, and starts afresh after it was left out", async () => {
    const { element } = await mountPanel();
    const input = byId("directions-search-input") as HTMLInputElement;
    fireEvent.input(input, { target: { value: "Soweto" } });

    await change(element, { stops: [STOP] });
    expect(byId("directions-search-input")).toBe(input);
    expect(input.value).toBe("Soweto");

    await change(element, { search: false });
    expect(queried("directions-search-input")).toBeNull();

    await change(element, {});
    expect(byId("directions-search-input")).toHaveValue("");
  });

  it("gives the stops and the search a host that adds no box", async () => {
    const { element } = await mountPanel();

    for (const tag of [tags.directionsStops, tags.placeSearch]) {
      expect(element.querySelector(tag)?.className).toBe(styles.elementHost);
    }
  });

  it.each([
    ["a composed group", tags.directionsStops],
    ["the travel mode switch", tags.segmented],
  ])("completes only once %s has drawn", async (_name, tag) => {
    const { element } = await mountPanel();
    let draw: () => void = () => {};
    const drawing = new Promise<void>((resolve) => {
      draw = resolve;
    });
    Object.defineProperty(element.querySelector(tag), "updateComplete", {
      get: () => drawing,
    });
    let completed = false;
    element.requestUpdate();
    const done = element.updateComplete.then(() => {
      completed = true;
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(completed).toBe(false);
    draw();
    await done;
    expect(completed).toBe(true);
  });

  describe("bringing the result into view", () => {
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    it("scrolls the status block to its start once a result has drawn, once", async () => {
      watchScrolling();
      const { element } = await mountPanel({ stops: [STOP] });
      expect(scrollIntoView).not.toHaveBeenCalled();
      let drawn = false;
      scrollIntoView.mockImplementation(() => {
        drawn =
          queried("directions-result") !== null &&
          queried("directions-stop-row") !== null;
      });

      await change(element, { stops: [STOP], state: DONE });
      await settle();
      await change(element, { stops: [STOP, OTHER], state: DONE });
      await settle();

      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
        block: "start",
        behavior: "smooth",
      });
      expect(scrollIntoView.mock.instances[0]).toBe(byId("directions-status"));
      expect(drawn).toBe(true);
    });

    it("waits for everything it composes when it opens with a result", async () => {
      watchScrolling();
      let drawn = false;
      scrollIntoView.mockImplementation(() => {
        drawn =
          queried("directions-result") !== null &&
          queried("directions-stop-row") !== null &&
          queried("directions-search-input") !== null;
      });

      await mountPanel({ stops: [STOP], state: DONE });
      await settle();

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(drawn).toBe(true);
    });

    it("jumps for a person who prefers reduced motion, and follows a change of that preference", async () => {
      watchScrolling();
      const { element } = await mountPanel({
        state: FAILED,
        reducedMotion: true,
      });
      await settle();
      expect(scrollIntoView).toHaveBeenLastCalledWith({
        block: "start",
        behavior: "auto",
      });

      await change(element, { state: FAILED, reducedMotion: false });
      await settle();
      expect(scrollIntoView).toHaveBeenCalledTimes(2);
    });

    it("scrolls again for the next result", async () => {
      watchScrolling();
      const { element } = await mountPanel({ state: DONE });
      await settle();
      await change(element, {
        state: { status: "loading", request: "route" },
      });
      await change(element, { state: FAILED });
      await settle();

      expect(scrollIntoView).toHaveBeenCalledTimes(2);
    });

    it("does not scroll for an element that has left the page", async () => {
      watchScrolling();
      const { element } = await mountPanel();
      hand(element, { state: DONE });
      element.flush();

      element.remove();
      await settle();

      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("does not scroll when the result goes before it has drawn", async () => {
      watchScrolling();
      const { element } = await mountPanel();
      hand(element, { state: DONE });
      element.flush();

      hand(element, {});
      element.flush();
      await settle();

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
