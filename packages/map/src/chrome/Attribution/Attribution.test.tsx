// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  buildAttribution,
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FAKE_VECTOR_BASEMAP,
} from "@mapcairn/core";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHROME_GAP_PX } from "../chromeSpacing";
import {
  mockRect,
  type ResizeObserverStub,
  renderChrome,
  stubResizeObserver,
  testChromeLayout,
  testMapContext,
} from "../MapChrome/chromeTestHarness";
import {
  ATTRIBUTION_FADE_MS,
  ATTRIBUTION_HOLD_MAX_MS,
  ATTRIBUTION_INTRO_MS,
  Attribution,
} from "./Attribution";
import { onMapIcon } from "./Attribution.css";

const BASEMAP: BasemapDefinition = {
  ...FAKE_VECTOR_BASEMAP,
  attribution: [
    { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
    { text: "Plain credit" },
  ],
};

/**
 * A map that has not mounted an engine, so the credits are not shown on
 * their own: these tests start from the collapsed button.
 */
const SETTLED = testMapContext({ adapter: null });

function button(): HTMLElement {
  return screen.getByRole("button", { name: "Map credits" });
}

function open(): HTMLElement {
  fireEvent.click(button());
  return screen.getByRole("region", { name: "Map credits" });
}

describe("Attribution placement after the room shrinks", () => {
  let observers: ResizeObserverStub;

  beforeEach(() => {
    observers = stubResizeObserver();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("moves beside the end stack when the room above shrinks after it opened, as a toolbar's rise does", () => {
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    const region = container.querySelector<HTMLElement>(
      '[data-chrome="attribution-popover"]',
    );
    if (!region) {
      throw new Error("No credits region");
    }
    const size = { content: 140, visible: 140 };
    Object.defineProperty(region, "scrollHeight", {
      get: () => size.content,
      configurable: true,
    });
    Object.defineProperty(region, "clientHeight", {
      get: () => size.visible,
      configurable: true,
    });
    expect(open()).toHaveAttribute("data-placement", "above");
    expect(observers.isObserved(region)).toBe(true);

    // MapChrome writes the popover's rise after the placement was decided, and
    // the room, and so the box, shrinks.
    size.visible = 80;
    act(() => {
      observers.trigger();
    });
    expect(region).toHaveAttribute("data-placement", "beside");
  });
});

describe("Attribution", () => {
  it("draws its bare icon with the map halo, so it shows on a light map in a dark theme", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    expect(button().className.split(" ")).toContain(onMapIcon);
  });

  it("adds the credits of the data layers that are on, after the map's", () => {
    renderChrome(
      <Attribution
        basemap={BASEMAP}
        layerCredits={[
          { text: "Credit: Sample provider", url: "https://sample.test/" },
          { text: "Plain layer credit" },
        ]}
      />,
      { map: SETTLED },
    );
    const items = [...open().querySelectorAll("li")].map(
      (li) => li.textContent,
    );
    expect(items).toEqual([
      ...buildAttribution(BASEMAP).map((entry) => entry.text),
      "Credit: Sample provider",
      "Plain layer credit",
    ]);
    expect(
      screen.getByRole("link", { name: "Credit: Sample provider" }),
    ).toHaveAttribute("href", "https://sample.test/");
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "//evil.example",
    "/relative",
  ])(
    "draws a credit as plain text when its address is %s, not a web address",
    (url) => {
      renderChrome(
        <Attribution
          basemap={{
            ...BASEMAP,
            attribution: [{ text: "Basemap credit", href: url }],
          }}
          layerCredits={[{ text: "Layer credit", url }]}
        />,
        { map: SETTLED },
      );
      const list = open();
      expect(list.textContent).toContain("Basemap credit");
      expect(list.textContent).toContain("Layer credit");
      expect(screen.queryByRole("link", { name: "Basemap credit" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Layer credit" })).toBeNull();
    },
  );

  it("lists a layer credit the map already gives only once", () => {
    renderChrome(
      <Attribution
        basemap={BASEMAP}
        layerCredits={[
          { text: "OpenStreetMap contributors", url: "https://osm.example/" },
          { text: "Plain layer credit" },
        ]}
      />,
      { map: SETTLED },
    );
    const items = [...open().querySelectorAll("li")].map(
      (li) => li.textContent,
    );
    expect(
      items.filter((text) => text === "OpenStreetMap contributors"),
    ).toHaveLength(1);
    expect(items).toContain("Plain layer credit");
  });

  it("is a collapsed Map credits button that controls a hidden region", () => {
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    const credits = button();
    expect(credits).toHaveAttribute("aria-expanded", "false");
    const controlled = credits.getAttribute("aria-controls");
    expect(controlled).toBeTruthy();
    const region = container.querySelector(`#${CSS.escape(controlled ?? "")}`);
    expect(region).toHaveAttribute("hidden");
    expect(container.querySelector('[data-chrome="attribution"]')).toBe(
      credits.closest("[data-chrome]"),
    );
  });

  it("opens into a labelled region of real links built from the basemap", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    const region = open();
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(region).toHaveAttribute(
      "id",
      button().getAttribute("aria-controls"),
    );
    expect(region).toHaveAttribute("data-chrome", "attribution-popover");
    const entries = buildAttribution(BASEMAP);
    for (const entry of entries) {
      if (entry.href) {
        const link = screen.getByRole("link", { name: entry.text });
        expect(link).toHaveAttribute("href", entry.href);
        expect(link).toHaveAttribute("rel", "noopener");
        expect(link).not.toHaveAttribute("target");
      } else {
        expect(region).toHaveTextContent(entry.text);
      }
    }
  });

  it("moves focus to the first link when it opens", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "OpenStreetMap contributors" }),
    );
  });

  it("closes on Escape and returns focus to the button", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(button());
  });

  it("closes when the button is pressed again", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    fireEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(button());
  });

  it("closes on a pointer down outside, but not inside", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    const region = open();
    fireEvent.pointerDown(region);
    expect(button()).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerDown(document.body);
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(button());
  });

  it("does not take focus back when it was already elsewhere", () => {
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    elsewhere.focus();
    fireEvent.pointerDown(elsewhere);
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it("closes when the map moves, but not for the view it opened on", () => {
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({ adapter: null, view: DEFAULT_FAKE_VIEW }),
    });
    open();
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({ adapter: null, view: DEFAULT_FAKE_VIEW }),
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({
        adapter: null,
        view: { ...DEFAULT_FAKE_VIEW, zoom: 5 },
      }),
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(button());
  });

  it("ignores keys other than Escape", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    fireEvent.keyDown(document.activeElement as Element, { key: "a" });
    expect(button()).toHaveAttribute("aria-expanded", "true");
  });

  it("names the engine credit too, so attribution is never dropped", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    expect(screen.getByRole("link", { name: "MapLibre" })).toBeInTheDocument();
  });

  /** Gives the (still hidden) region a content height and a visible height. */
  function sizeRegion(
    container: HTMLElement,
    size: { content: number; visible: number },
  ) {
    const region = container.querySelector<HTMLElement>(
      '[data-chrome="attribution-popover"]',
    );
    if (!region) {
      throw new Error("No credits region");
    }
    Object.defineProperty(region, "scrollHeight", {
      get: () => size.content,
      configurable: true,
    });
    Object.defineProperty(region, "clientHeight", {
      get: () => size.visible,
      configurable: true,
    });
  }

  it("opens above the button when the credits fit there", () => {
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    sizeRegion(container, { content: 120, visible: 120 });
    expect(open()).toHaveAttribute("data-placement", "above");
  });

  it("moves beside the end stack when the credits would scroll above the button", () => {
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    const size = { content: 140, visible: 48 };
    sizeRegion(container, size);
    const region = open();
    expect(region).toHaveAttribute("data-placement", "beside");
    // Focus still lands on the first link.
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "OpenStreetMap contributors" }),
    );

    // Closed and opened again with room above, it goes back above.
    fireEvent.click(button());
    size.visible = 140;
    expect(open()).toHaveAttribute("data-placement", "above");
  });
});

/*
 * The popover rises over the whole bottom row only while it shares width with
 * the readout in bottom-start: `data-readout-clear` tells the CSS to drop the
 * rise once the two never overlap horizontally.
 */
describe("Attribution beside the readout", () => {
  const POPOVER = { left: 700, top: 300, width: 300, height: 120 };
  const READOUT = { left: 12, top: 400, width: 200, height: 70 };

  let observers: ResizeObserverStub;

  beforeEach(() => {
    observers = stubResizeObserver();
  });

  /** Reports that `property` has finished transitioning on `target`, as a browser does. */
  function endTransition(target: Element, property: string) {
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: property });
    fireEvent(target, event);
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The credits inside a chrome root, with a bottom-start slot when `readout` is given. */
  function mount(readout: boolean) {
    const result = renderChrome(
      <div data-chrome-root>
        {readout ? <div data-chrome="bottom-start">scale</div> : null}
        <Attribution basemap={BASEMAP} />
      </div>,
      { map: SETTLED },
    );
    const slot = result.container.querySelector<HTMLElement>(
      '[data-chrome="bottom-start"]',
    );
    const region = result.container.querySelector<HTMLElement>(
      '[data-chrome="attribution-popover"]',
    );
    if (readout && slot) {
      mockRect(slot, READOUT);
    }
    if (region) {
      mockRect(region, POPOVER);
    }
    const chromeRoot =
      result.container.querySelector<HTMLElement>("[data-chrome-root]");
    if (!chromeRoot) {
      throw new Error("No chrome root");
    }
    return { ...result, slot, region, chromeRoot };
  }

  it("is clear of the readout when the popover starts a gap after the readout's end edge", () => {
    mount(true);
    // The readout ends at 212; the popover starts at 700.
    expect(open()).toHaveAttribute("data-readout-clear", "true");
  });

  it("is not clear when the popover would overlap the readout", () => {
    const { region } = mount(true);
    if (!region) {
      throw new Error("No credits region");
    }
    mockRect(region, { ...POPOVER, left: 100 });
    expect(open()).not.toHaveAttribute("data-readout-clear");
  });

  it("is not clear when the popover starts closer to the readout than the gap between slots", () => {
    const { region } = mount(true);
    if (!region) {
      throw new Error("No credits region");
    }
    const readoutEnd = READOUT.left + READOUT.width;
    mockRect(region, { ...POPOVER, left: readoutEnd + CHROME_GAP_PX - 1 });
    expect(open()).not.toHaveAttribute("data-readout-clear");
    fireEvent.click(button());
    mockRect(region, { ...POPOVER, left: readoutEnd + CHROME_GAP_PX });
    expect(open()).toHaveAttribute("data-readout-clear", "true");
  });

  it("is clear when there is no readout to share width with", () => {
    mount(false);
    expect(open()).toHaveAttribute("data-readout-clear", "true");
  });

  it("watches the popover, the readout and the chrome while it is open, and measures again when the readout grows", () => {
    const { slot, chromeRoot } = mount(true);
    const region = open();
    expect(region).toHaveAttribute("data-readout-clear", "true");
    expect(observers.isObserved(region)).toBe(true);
    expect(observers.isObserved(chromeRoot)).toBe(true);
    if (!slot) {
      throw new Error("No readout slot");
    }
    expect(observers.isObserved(slot)).toBe(true);

    // The cursor coordinates make the readout wider than the room before the popover.
    mockRect(slot, { ...READOUT, width: POPOVER.left });
    act(() => {
      observers.trigger();
    });
    expect(region).not.toHaveAttribute("data-readout-clear");

    mockRect(slot, READOUT);
    act(() => {
      observers.trigger();
    });
    expect(region).toHaveAttribute("data-readout-clear", "true");
  });

  it("measures again when the readout has slid sideways with no change of size", () => {
    const { slot } = mount(true);
    const region = open();
    expect(region).toHaveAttribute("data-readout-clear", "true");
    if (!slot) {
      throw new Error("No readout slot");
    }

    // The side panel opens: the readout's end edge passes the popover's start edge.
    mockRect(slot, { ...READOUT, left: POPOVER.left });
    act(() => {
      endTransition(slot, "transform");
    });
    expect(region).not.toHaveAttribute("data-readout-clear");

    // The panel closes and the readout slides back.
    mockRect(slot, READOUT);
    act(() => {
      endTransition(slot, "transform");
    });
    expect(region).toHaveAttribute("data-readout-clear", "true");
  });

  it("does not measure again for the readout's other transitions, or those of what is inside it", () => {
    const { slot } = mount(true);
    const region = open();
    if (!slot) {
      throw new Error("No readout slot");
    }
    const inner = slot.appendChild(document.createElement("span"));
    mockRect(slot, { ...READOUT, left: POPOVER.left });

    act(() => {
      endTransition(slot, "opacity");
      endTransition(inner, "transform");
    });
    expect(region).toHaveAttribute("data-readout-clear", "true");
  });

  it("stops listening for the readout's transitions when the popover closes", () => {
    const { slot } = mount(true);
    const region = open();
    if (!slot) {
      throw new Error("No readout slot");
    }
    fireEvent.click(button());
    mockRect(slot, { ...READOUT, left: POPOVER.left });
    act(() => {
      endTransition(slot, "transform");
    });
    expect(region).toHaveAttribute("data-readout-clear", "true");
  });

  it("leaves nothing observed while the popover is closed", () => {
    mount(true);
    expect(observers.active).toBe(0);
    open();
    expect(observers.active).toBeGreaterThan(0);
    fireEvent.click(button());
    expect(observers.active).toBe(0);
  });
});

/*
 * The popover's offset slides when the readout's height changes, but not as it
 * opens: `data-settled` marks the popover as having been on screen for a frame.
 */
describe("Attribution settling", () => {
  const FRAME_MS = 20;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is not settled as it opens, and is a frame later", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    const region = open();
    expect(region).not.toHaveAttribute("data-settled");
    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    expect(region).toHaveAttribute("data-settled", "true");
  });

  it("is not settled again once it closes and opens again", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    const region = open();
    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    fireEvent.click(button());
    expect(region).not.toHaveAttribute("data-settled");
    fireEvent.click(button());
    expect(region).not.toHaveAttribute("data-settled");
  });

  it("never settles with reduced motion, so its offset has no transition", () => {
    const services = createFakeServices();
    services.fakes.preferences.set({ reducedMotion: true });
    renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
      services,
    });
    const region = open();
    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    expect(region).not.toHaveAttribute("data-settled");
  });

  it("does not settle if it closes within the frame", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    const region = open();
    fireEvent.click(button());
    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    expect(region).not.toHaveAttribute("data-settled");
  });
});

/*
 * OSMF attribution guidelines: credits may be collapsed only after they have
 * been shown, on dismissal, on map interaction or after about five seconds.
 */
describe("Attribution on first load", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The popover the button controls, shown or not. */
  function region(): HTMLElement {
    const id = button().getAttribute("aria-controls") ?? "";
    const popover = document.getElementById(id);
    if (!popover) {
      throw new Error("No credits popover");
    }
    return popover;
  }

  /** A map whose engine mounts, with a way to report a user zoom. */
  function mountedMap() {
    const listeners = new Set<() => void>();
    const map = testMapContext({
      onUserZoom: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    });
    const userZoom = () => {
      act(() => {
        for (const listener of [...listeners]) {
          listener();
        }
      });
    };
    return { map, userZoom, listeners };
  }

  it("waits for the map to start, then shows the credits without taking focus", () => {
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
    const before = document.activeElement;
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext(),
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(region()).toBeVisible();
    expect(region()).not.toHaveAttribute("role");
    expect(document.activeElement).toBe(before);
  });

  it("marks the root once the first showing has started, so callers can tell a collapsed start from a finished intro", () => {
    const { rerenderChrome, container } = renderChrome(
      <Attribution basemap={BASEMAP} />,
      { map: SETTLED },
    );
    const root = container.querySelector('[data-chrome="attribution"]');
    expect(root).not.toHaveAttribute("data-intro-started");
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext(),
    });
    expect(root).toHaveAttribute("data-intro-started", "true");
  });

  it("collapses after five seconds, fading out", () => {
    vi.useFakeTimers();
    renderChrome(<Attribution basemap={BASEMAP} />);
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS - 1);
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(region()).toHaveAttribute("data-closing", "true");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_FADE_MS);
    });
    expect(region()).toHaveAttribute("hidden");
    expect(region()).not.toHaveAttribute("data-closing");
  });

  it("collapses at once, without a fade, under reduced motion", () => {
    vi.useFakeTimers();
    const services = createFakeServices();
    services.fakes.preferences.set({ reducedMotion: true });
    renderChrome(<Attribution basemap={BASEMAP} />, { services });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(region()).toHaveAttribute("hidden");
    expect(region()).not.toHaveAttribute("data-closing");
  });

  it("collapses on the first zoom the person makes", () => {
    vi.useFakeTimers();
    const { map, userZoom, listeners } = mountedMap();
    renderChrome(<Attribution basemap={BASEMAP} />, { map });
    userZoom();
    expect(button()).toHaveAttribute("aria-expanded", "false");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_FADE_MS);
    });
    expect(region()).toHaveAttribute("hidden");
    expect(listeners.size).toBe(0);
  });

  it("collapses when the map moves", () => {
    vi.useFakeTimers();
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />);
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW, zoom: 5 } }),
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("stays open when the map reports the same view again, as after a resize", () => {
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />);
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext({
        view: {
          ...DEFAULT_FAKE_VIEW,
          center: { ...DEFAULT_FAKE_VIEW.center },
        },
      }),
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
  });

  it("collapses on a press outside it", () => {
    renderChrome(<Attribution basemap={BASEMAP} />);
    fireEvent.pointerDown(document.body);
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a press of the button, like an open popover", () => {
    renderChrome(<Attribution basemap={BASEMAP} />);
    fireEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(region()).toHaveAttribute("hidden");
  });

  it("stays open once focus moves into it", () => {
    vi.useFakeTimers();
    renderChrome(<Attribution basemap={BASEMAP} />);
    const link = screen.getByRole("link", {
      name: "OpenStreetMap contributors",
    });
    act(() => {
      link.focus();
    });
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(document.activeElement).toBe(link);
  });

  it("is shown only once", () => {
    vi.useFakeTimers();
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />);
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);
    });
    rerenderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    rerenderChrome(<Attribution basemap={BASEMAP} />, {
      map: testMapContext(),
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("waits while another card holds it back, then shows them once for the full time", () => {
    vi.useFakeTimers();
    const { rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} introHeld />,
    );
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(button().closest("[data-chrome]")).not.toHaveAttribute(
      "data-intro-started",
    );
    // The held time does not count against the five seconds.
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS * 3);
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");

    rerenderChrome(<Attribution basemap={BASEMAP} introHeld={false} />);
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS - 1);
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("holds in the side-panel layout too: the host decides by layout, not the credits", () => {
    renderChrome(<Attribution basemap={BASEMAP} introHeld />, {
      layout: testChromeLayout({ layout: "panel" }),
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("says it is held while it waits, and not once it has started", () => {
    const { rerenderChrome, container } = renderChrome(
      <Attribution basemap={BASEMAP} introHeld />,
    );
    const root = container.querySelector('[data-chrome="attribution"]');
    expect(root).toHaveAttribute("data-intro-held", "true");
    expect(root).not.toHaveAttribute("data-intro-started");
    rerenderChrome(<Attribution basemap={BASEMAP} introHeld={false} />);
    expect(root).not.toHaveAttribute("data-intro-held");
    expect(root).toHaveAttribute("data-intro-started", "true");
  });

  it("is not held when the host holds nothing", () => {
    const { container } = renderChrome(<Attribution basemap={BASEMAP} />);
    expect(
      container.querySelector('[data-chrome="attribution"]'),
    ).not.toHaveAttribute("data-intro-held");
  });

  describe("the hold ends by itself", () => {
    it("on the first zoom the person makes", () => {
      vi.useFakeTimers();
      const { map, userZoom } = mountedMap();
      renderChrome(<Attribution basemap={BASEMAP} introHeld />, { map });
      expect(button()).toHaveAttribute("aria-expanded", "false");
      userZoom();
      expect(button()).toHaveAttribute("aria-expanded", "true");
    });

    it("when the map moves", () => {
      vi.useFakeTimers();
      const { rerenderChrome } = renderChrome(
        <Attribution basemap={BASEMAP} introHeld />,
      );
      expect(button()).toHaveAttribute("aria-expanded", "false");
      rerenderChrome(<Attribution basemap={BASEMAP} introHeld />, {
        map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW, zoom: 5 } }),
      });
      expect(button()).toHaveAttribute("aria-expanded", "true");
    });

    it("but not when the map reports the same view again, as after a resize", () => {
      vi.useFakeTimers();
      const { rerenderChrome } = renderChrome(
        <Attribution basemap={BASEMAP} introHeld />,
      );
      rerenderChrome(<Attribution basemap={BASEMAP} introHeld />, {
        map: testMapContext({ view: { ...DEFAULT_FAKE_VIEW } }),
      });
      expect(button()).toHaveAttribute("aria-expanded", "false");
    });

    it("after the longest it may wait, however long the other card stays", () => {
      vi.useFakeTimers();
      renderChrome(<Attribution basemap={BASEMAP} introHeld />);
      act(() => {
        vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS - 1);
      });
      expect(button()).toHaveAttribute("aria-expanded", "false");
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(button()).toHaveAttribute("aria-expanded", "true");
      act(() => {
        vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
      });
      expect(button()).toHaveAttribute("aria-expanded", "false");
    });

    it("and the intro still runs once: a hold that comes back later does not repeat it", () => {
      vi.useFakeTimers();
      const { rerenderChrome } = renderChrome(
        <Attribution basemap={BASEMAP} introHeld />,
      );
      act(() => {
        vi.advanceTimersByTime(
          ATTRIBUTION_HOLD_MAX_MS + ATTRIBUTION_INTRO_MS * 2,
        );
      });
      rerenderChrome(<Attribution basemap={BASEMAP} introHeld={false} />);
      rerenderChrome(<Attribution basemap={BASEMAP} introHeld />);
      act(() => {
        vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS * 2);
      });
      expect(button()).toHaveAttribute("aria-expanded", "false");
    });

    it("never starts a timer while the map has not started", () => {
      vi.useFakeTimers();
      const { rerenderChrome } = renderChrome(
        <Attribution basemap={BASEMAP} introHeld />,
        { map: SETTLED },
      );
      act(() => {
        vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS * 2);
      });
      rerenderChrome(<Attribution basemap={BASEMAP} introHeld />, {
        map: testMapContext(),
      });
      expect(button()).toHaveAttribute("aria-expanded", "false");
      act(() => {
        vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS);
      });
      expect(button()).toHaveAttribute("aria-expanded", "true");
    });
  });

  it("counts as shown when the person opens it while it is held back, so releasing the hold does not show it again", () => {
    vi.useFakeTimers();
    const { rerenderChrome } = renderChrome(
      <Attribution basemap={BASEMAP} introHeld />,
    );
    expect(open()).toBeVisible();
    fireEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "false");
    rerenderChrome(<Attribution basemap={BASEMAP} introHeld={false} />);
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("does not hold back a first showing that has begun", () => {
    vi.useFakeTimers();
    const { rerenderChrome } = renderChrome(<Attribution basemap={BASEMAP} />);
    expect(button()).toHaveAttribute("aria-expanded", "true");
    rerenderChrome(<Attribution basemap={BASEMAP} introHeld />);
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);
    });
    expect(button()).toHaveAttribute("aria-expanded", "false");
  });

  it("stays open when the person opens it themselves", () => {
    vi.useFakeTimers();
    renderChrome(<Attribution basemap={BASEMAP} />);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(button()).toHaveAttribute("aria-expanded", "true");
    act(() => {
      vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS * 3);
    });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "OpenStreetMap contributors" }),
    );
  });
});

describe("Attribution about link", () => {
  const ABOUT = { href: "/", label: "About MapCairn" };

  it("lists the host's own page after the credits, as a plain link", () => {
    renderChrome(<Attribution basemap={BASEMAP} aboutLink={ABOUT} />, {
      map: SETTLED,
    });
    const region = open();
    const links = Array.from(region.querySelectorAll("a"));
    const about = links.at(-1);
    expect(about).toHaveTextContent("About MapCairn");
    expect(about).toHaveAttribute("href", "/");
    expect(about).not.toHaveAttribute("target");
    expect(links.length).toBeGreaterThan(1);
    expect(
      screen.getByRole("link", { name: "OpenStreetMap contributors" }),
    ).toBeInTheDocument();
  });

  it("is reachable by Tab after the last credit", () => {
    renderChrome(<Attribution basemap={BASEMAP} aboutLink={ABOUT} />, {
      map: SETTLED,
    });
    const region = open();
    const order = Array.from(region.querySelectorAll("a")).map(
      (link) => link.textContent,
    );
    expect(order.indexOf("About MapCairn")).toBe(order.length - 1);
  });

  it("stays open while it is pressed, as a press inside the popover does", () => {
    renderChrome(<Attribution basemap={BASEMAP} aboutLink={ABOUT} />, {
      map: SETTLED,
    });
    const region = open();
    fireEvent.pointerDown(screen.getByRole("link", { name: "About MapCairn" }));
    expect(region).toBeVisible();
  });

  it("accepts an address on another site too", () => {
    renderChrome(
      <Attribution
        basemap={BASEMAP}
        aboutLink={{ href: "https://example.org/about", label: "About us" }}
      />,
      { map: SETTLED },
    );
    open();
    expect(screen.getByRole("link", { name: "About us" })).toHaveAttribute(
      "href",
      "https://example.org/about",
    );
  });

  it.each(["javascript:alert(1)", "//example.org", "about"])(
    "leaves out an address that is not a site path or a web address: %s",
    (href) => {
      renderChrome(
        <Attribution
          basemap={BASEMAP}
          aboutLink={{ href, label: "About us" }}
        />,
        { map: SETTLED },
      );
      open();
      expect(screen.queryByRole("link", { name: "About us" })).toBeNull();
    },
  );

  it("adds nothing when the host gives none", () => {
    renderChrome(<Attribution basemap={BASEMAP} />, { map: SETTLED });
    open();
    expect(screen.queryByRole("link", { name: "About MapCairn" })).toBeNull();
  });
});

describe("Attribution message catalogue", () => {
  it("names the button and the popover from one key", () => {
    const { services } = renderChrome(<Attribution basemap={BASEMAP} />, {
      map: SETTLED,
    });
    const keys = services.fakes.messages.calls.map((call) => call.key);
    expect(keys).toContain("chrome.attribution.label");
    expect(
      screen.getByRole("button", { name: "Map credits" }),
    ).toBeInTheDocument();
  });
});
