// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  DEFAULT_FAKE_VIEW,
  FAKE_VECTOR_BASEMAP,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { CHROME_GAP_PX } from "../chromeSpacing";
import {
  mockRect,
  type ResizeObserverStub,
  stubResizeObserver,
} from "../MapChrome/chromeTestHarness";
import { elementHost, onMapIcon } from "./Attribution.css";
import type { CreditsElement } from "./CreditsElement";
import { creditsContent } from "./creditsContent";
import { ATTRIBUTION_FADE_MS, ATTRIBUTION_INTRO_MS } from "./creditsSession";

const tags = definePrivateElements();

const BASEMAP: BasemapDefinition = {
  ...FAKE_VECTOR_BASEMAP,
  attribution: [
    { text: "OpenStreetMap contributors", href: "https://osm.example/copy" },
    { text: "Plain credit" },
  ],
};

const MOVED = { ...DEFAULT_FAKE_VIEW, zoom: 5 };

const CONTENT = creditsContent({
  basemap: BASEMAP,
  engineCredits: [],
  layerCredits: [],
  aboutLink: { href: "/about", label: "About MapCairn" },
  messages: new FakeMessageCatalogue(),
  regionName: "Map credits",
});

/** A source of user zooms, and who is listening to it. */
function userZooms() {
  const listeners = new Set<() => void>();
  return {
    listeners,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    zoom: () => {
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

type Settable = Partial<
  Pick<
    CreditsElement,
    "content" | "view" | "started" | "reducedMotion" | "onCursorLeave"
  >
> & { readonly onUserZoom?: CreditsElement["onUserZoom"] };

function create(properties: Settable = {}): CreditsElement {
  const element = document.createElement(tags.credits) as CreditsElement;
  element.regionId = "credits-region";
  element.content = CONTENT;
  element.view = DEFAULT_FAKE_VIEW;
  Object.assign(element, properties);
  return element;
}

/** Credits whose map has not started, so they begin collapsed. */
async function collapsed(properties: Settable = {}): Promise<CreditsElement> {
  return mountElement(create(properties));
}

/** Credits whose map has started, so they show by themselves. */
async function started(properties: Settable = {}): Promise<CreditsElement> {
  return mountElement(create({ started: true, ...properties }));
}

async function set(element: CreditsElement, properties: Settable) {
  Object.assign(element, properties);
  await element.updateComplete;
}

const button = () => screen.getByRole("button", { name: "Map credits" });
const popover = (element: CreditsElement) =>
  element.querySelector('[data-chrome="attribution-popover"]') as HTMLElement;
const root = (element: CreditsElement) =>
  element.querySelector('[data-chrome="attribution"]') as HTMLElement;
const firstLink = () =>
  screen.getByRole("link", { name: "OpenStreetMap contributors" });

/** A press of the button, as a browser makes it, then the redraw. */
async function press(element: CreditsElement) {
  button().click();
  await element.updateComplete;
}

/** Runs the timers, then waits for what they changed to be drawn. */
async function advance(element: CreditsElement, ms: number) {
  vi.advanceTimersByTime(ms);
  await element.updateComplete;
}

/** Escape, as a browser sends it: an event the credits can cancel. */
function pressEscape(target: Element): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  unmountElements();
  vi.useRealTimers();
});

describe("the private credits element", () => {
  it("draws in the light DOM, with a host that makes no box and no style attribute", async () => {
    const element = await collapsed();
    element.className = elementHost;

    expect(element.shadowRoot).toBeNull();
    expect(root(element).parentElement).toBe(element);
    expect(element.innerHTML).not.toMatch(/style=/);
  });

  it("holds only the credits as text, with no space from its template", async () => {
    const element = await collapsed();
    const credits = [
      ...CONTENT.entries.map((entry) => entry.text),
      "About MapCairn",
    ].join("");

    expect(popover(element).textContent).toBe(credits);
    expect(element.textContent).toBe(credits);
  });

  it("is a collapsed button that controls a hidden region named as it is told", async () => {
    const element = await collapsed({
      content: { ...CONTENT, regionName: "Map credits (Pine)" },
    });
    const region = popover(element);

    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(button().getAttribute("aria-controls")).toBe("credits-region");
    expect(button().className.split(" ")).toContain(onMapIcon);
    expect(region.id).toBe("credits-region");
    expect(region.tagName).toBe("SECTION");
    expect(region.getAttribute("aria-label")).toBe("Map credits (Pine)");
    expect(region.getAttribute("tabindex")).toBe("-1");
    expect(region.getAttribute("data-placement")).toBe("above");
    expect(region.hidden).toBe(true);
  });

  it("opens into real links, with plain text for a credit with no address", async () => {
    const element = await collapsed();
    await press(element);
    const region = popover(element);

    expect(region.hidden).toBe(false);
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(firstLink().getAttribute("href")).toBe("https://osm.example/copy");
    expect(firstLink().getAttribute("rel")).toBe("noopener");
    expect(firstLink().hasAttribute("target")).toBe(false);
    const items = [...region.querySelectorAll("li")].map(
      (item) => item.textContent,
    );
    expect(items).toEqual([
      ...CONTENT.entries.map((entry) => entry.text),
      "About MapCairn",
    ]);
    expect(screen.queryByRole("link", { name: "Plain credit" })).toBeNull();
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "//evil.example",
    "/relative",
  ])(
    "draws a credit as plain text when its address is %s, not a web address",
    async (url) => {
      const element = await collapsed({
        content: {
          ...CONTENT,
          entries: [{ text: "Hostile credit", href: url }],
          about: null,
        },
      });
      await press(element);

      expect(popover(element).textContent).toContain("Hostile credit");
      expect(popover(element).querySelector("a")).toBeNull();
    },
  );

  it.each(["/", "https://example.org/about"])(
    "links the host's About line to %s",
    async (href) => {
      const element = await collapsed({
        content: { ...CONTENT, about: { href, label: "About us" } },
      });
      await press(element);

      expect(
        screen.getByRole("link", { name: "About us" }).getAttribute("href"),
      ).toBe(href);
    },
  );

  it.each(["javascript:alert(1)", "//example.org", "about"])(
    "leaves out an About address that is not a site path or a web address: %s",
    async (href) => {
      const element = await collapsed({
        content: { ...CONTENT, about: { href, label: "About us" } },
      });
      await press(element);

      expect(popover(element).textContent).not.toContain("About us");
    },
  );

  it("lists the host's About link last, in the same tab", async () => {
    const element = await collapsed();
    await press(element);
    const about = [...popover(element).querySelectorAll("a")].at(-1);

    expect(about?.textContent).toBe("About MapCairn");
    expect(about?.getAttribute("href")).toBe("/about");
    expect(about?.hasAttribute("target")).toBe(false);
  });

  it("draws no About line when there is none", async () => {
    const element = await collapsed({
      content: { ...CONTENT, about: null },
    });
    await press(element);

    expect(popover(element).querySelectorAll("li")).toHaveLength(
      CONTENT.entries.length,
    );
  });

  it("keeps the focused link, with its own address, when a credit joins before it", async () => {
    const element = await collapsed();
    await press(element);
    const link = firstLink();

    await set(element, {
      content: {
        ...CONTENT,
        entries: [
          { text: "New credit", href: "https://new.example/" },
          ...CONTENT.entries,
        ],
      },
    });

    expect(firstLink()).toBe(link);
    expect(document.activeElement).toBe(link);
  });
});

describe("opening and closing the credits", () => {
  it("moves focus to the first link", async () => {
    const element = await collapsed();
    button().focus();

    await press(element);

    expect(document.activeElement).toBe(firstLink());
  });

  it("moves focus to the first link again each time", async () => {
    const element = await collapsed();
    await press(element);
    await press(element);

    await press(element);

    expect(document.activeElement).toBe(firstLink());
  });

  it("focuses the region when it has no link", async () => {
    const element = await collapsed({
      content: {
        ...CONTENT,
        entries: [{ text: "Plain credit", href: undefined }],
        about: null,
      },
    });

    await press(element);

    expect(document.activeElement).toBe(popover(element));
  });

  it("leaves focus on the button after a second press made before it has drawn", async () => {
    const element = await collapsed();
    button().focus();

    button().click();
    await press(element);

    expect(popover(element).hidden).toBe(true);
    expect(document.activeElement).toBe(button());
  });

  it("does not take focus that has moved elsewhere since the press", async () => {
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    const element = await collapsed();
    button().focus();

    button().click();
    elsewhere.focus();
    await element.updateComplete;

    expect(popover(element).hidden).toBe(false);
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it("takes no focus when it leaves the page before it has drawn", async () => {
    const element = await collapsed();
    const links = vi.spyOn(HTMLElement.prototype, "focus");

    button().click();
    element.remove();
    links.mockClear();
    await element.updateComplete;

    expect(links).not.toHaveBeenCalled();
    links.mockRestore();
  });

  it("forgets a request left unanswered when it left the page", async () => {
    const element = await collapsed();
    const page = document.activeElement;

    // As in Safari, the press leaves focus where it was.
    button().click();
    element.remove();
    await element.updateComplete;
    document.body.append(element);
    await element.updateComplete;

    expect(popover(element).hidden).toBe(false);
    expect(document.activeElement).toBe(page);
  });

  it("takes no focus on a later redraw", async () => {
    const element = await collapsed();
    await press(element);
    button().focus();

    await set(element, { content: { ...CONTENT } });

    expect(document.activeElement).toBe(button());
  });

  it("closes on Escape, says it used the key and returns focus to the button", async () => {
    const element = await collapsed();
    await press(element);

    const event = pressEscape(document.activeElement as Element);
    await element.updateComplete;

    expect(event.defaultPrevented).toBe(true);
    expect(popover(element).hidden).toBe(true);
    expect(document.activeElement).toBe(button());
  });

  it("leaves Escape alone while closed, and other keys while open", async () => {
    const element = await collapsed();
    button().focus();
    expect(pressEscape(button()).defaultPrevented).toBe(false);

    await press(element);
    fireEvent.keyDown(document.activeElement as Element, { key: "a" });
    await element.updateComplete;

    expect(popover(element).hidden).toBe(false);
  });

  it("closes when the button is pressed again", async () => {
    const element = await collapsed();
    await press(element);

    await press(element);

    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button());
  });

  it("closes on a pointer down outside, but not inside", async () => {
    const element = await collapsed();
    await press(element);

    fireEvent.pointerDown(popover(element));
    fireEvent.pointerDown(screen.getByRole("link", { name: "About MapCairn" }));
    await element.updateComplete;
    expect(popover(element).hidden).toBe(false);

    fireEvent.pointerDown(document.body);
    await element.updateComplete;

    expect(popover(element).hidden).toBe(true);
    expect(document.activeElement).toBe(button());
  });

  it.each([
    ["anything but the map", false, 1],
    ["the map", true, 0],
  ])(
    "reports the cursor as gone when the pointer leaves the popover for %s",
    async (_name, toMap, calls) => {
      const onCursorLeave = vi.fn();
      const element = await collapsed({ onCursorLeave });
      await press(element);
      const next = document.createElement("div");
      if (toMap) {
        next.setAttribute("data-map-host", "");
      }
      document.body.append(next);

      popover(element).dispatchEvent(
        new PointerEvent("pointerleave", { relatedTarget: next }),
      );

      expect(onCursorLeave).toHaveBeenCalledTimes(calls);
      next.remove();
    },
  );

  it("does not take focus back when it was already elsewhere", async () => {
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    const element = await collapsed();
    await press(element);
    elsewhere.focus();

    fireEvent.pointerDown(elsewhere);
    await element.updateComplete;

    expect(popover(element).hidden).toBe(true);
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it("closes when the map moves, but not for the view it opened on", async () => {
    const element = await collapsed();
    await press(element);

    await set(element, { view: { ...DEFAULT_FAKE_VIEW } });
    expect(popover(element).hidden).toBe(false);

    await set(element, { view: MOVED });

    expect(popover(element).hidden).toBe(true);
    expect(document.activeElement).toBe(button());
  });
});

describe("the credits element's first showing", () => {
  it("shows in the first draw once the map has started, taking no focus", async () => {
    const element = create({ started: true });
    const before = document.activeElement;

    await mountElement(element);

    expect(popover(element).hidden).toBe(false);
    expect(popover(element).hasAttribute("role")).toBe(false);
    expect(root(element).getAttribute("data-intro-started")).toBe("true");
    expect(document.activeElement).toBe(before);
  });

  it("waits for the map to start", async () => {
    const element = await collapsed();
    expect(root(element).hasAttribute("data-intro-started")).toBe(false);

    await set(element, { started: true });

    expect(popover(element).hidden).toBe(false);
    expect(root(element).getAttribute("data-intro-started")).toBe("true");
  });

  it("fades out after the credits timer, then hides", async () => {
    vi.useFakeTimers();
    const element = await started();

    await advance(element, ATTRIBUTION_INTRO_MS);

    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(popover(element).getAttribute("data-closing")).toBe("true");
    expect(popover(element).hidden).toBe(false);

    await advance(element, ATTRIBUTION_FADE_MS);

    expect(popover(element).hidden).toBe(true);
    expect(popover(element).hasAttribute("data-closing")).toBe(false);
  });

  it("hides at once, with no fade, under reduced motion", async () => {
    vi.useFakeTimers();
    const element = await started({ reducedMotion: true });

    await advance(element, ATTRIBUTION_INTRO_MS);

    expect(popover(element).hidden).toBe(true);
    expect(popover(element).hasAttribute("data-closing")).toBe(false);
  });

  it("collapses on the first zoom the person makes", async () => {
    const zooms = userZooms();
    const element = await started({ onUserZoom: zooms.subscribe });

    zooms.zoom();
    await element.updateComplete;

    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(zooms.listeners.size).toBe(0);
  });

  it("collapses on a press outside it", async () => {
    const element = await started({ reducedMotion: true });

    fireEvent.pointerDown(document.body);
    await element.updateComplete;

    expect(popover(element).hidden).toBe(true);
  });

  it("stays open once focus moves into it", async () => {
    vi.useFakeTimers();
    const element = await started();

    firstLink().focus();
    await advance(element, ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);

    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(firstLink());
  });
});

describe("the credits element off the page", () => {
  it("lets go of its timers, its zoom listener and the outside press", async () => {
    vi.useFakeTimers();
    const zooms = userZooms();
    const removed = vi.spyOn(document, "removeEventListener");
    const element = await started({ onUserZoom: zooms.subscribe });

    element.remove();

    expect(zooms.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(removed).toHaveBeenCalledWith("pointerdown", expect.any(Function));
    removed.mockRestore();
  });

  it("starts nothing when it left before its first draw", async () => {
    const zooms = userZooms();
    const element = create({ started: true, onUserZoom: zooms.subscribe });
    document.body.append(element);

    element.remove();
    await element.updateComplete;

    expect(zooms.listeners.size).toBe(0);
  });

  it("takes up again what it still needs when it returns", async () => {
    const zooms = userZooms();
    const element = await started({ onUserZoom: zooms.subscribe });
    element.remove();

    document.body.append(element);
    await element.updateComplete;

    expect(zooms.listeners.size).toBe(1);
  });
});

/** Boxes and sizes a browser would measure; happy-dom does no layout. */
describe("where the credits popover sits", () => {
  const POPOVER = { left: 700, top: 300, width: 300, height: 120 };
  const READOUT = { left: 12, top: 400, width: 200, height: 70 };
  const GAP = CHROME_GAP_PX;
  let observers: ResizeObserverStub;

  beforeEach(() => {
    observers = stubResizeObserver();
  });

  afterEach(() => {
    for (const chrome of chromes.splice(0)) {
      chrome.remove();
    }
    vi.unstubAllGlobals();
  });

  /** Gives the region a content height and a visible height. */
  function sizeRegion(
    element: CreditsElement,
    size: { content: number; visible: number },
  ) {
    const region = popover(element);
    Object.defineProperty(region, "scrollHeight", {
      get: () => size.content,
      configurable: true,
    });
    Object.defineProperty(region, "clientHeight", {
      get: () => size.visible,
      configurable: true,
    });
    return region;
  }

  /** The credits inside a chrome root, with a bottom-start slot when `readout` is given. */
  async function inChrome(readout: boolean, barRect?: typeof READOUT) {
    const chrome = document.createElement("div");
    chrome.setAttribute("data-chrome-root", "");
    if (barRect) {
      const bar = document.createElement("div");
      bar.setAttribute("data-chrome", "bar");
      chrome.append(bar);
      mockRect(bar, barRect);
    }
    const slot = document.createElement("div");
    slot.setAttribute("data-chrome", "bottom-start");
    if (readout) {
      chrome.append(slot);
      mockRect(slot, READOUT);
    }
    const element = create();
    chrome.append(element);
    document.body.append(chrome);
    chromes.push(chrome);
    await element.updateComplete;
    const region = popover(element);
    mockRect(region, POPOVER);
    return { element, chrome, slot, region };
  }

  const chromes: HTMLElement[] = [];

  /** Reports that `property` has finished transitioning on `target`, as a browser does. */
  function endTransition(target: Element, property: string) {
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: property });
    target.dispatchEvent(event);
  }

  it("stays above the button when the credits fit there", async () => {
    const element = await collapsed();
    sizeRegion(element, { content: 120, visible: 120 });

    await press(element);

    expect(popover(element).getAttribute("data-placement")).toBe("above");
  });

  it("moves beside the end stack as it is drawn when the credits would scroll, and starts above again", async () => {
    const element = await collapsed();
    const size = { content: 140, visible: 48 };
    const region = sizeRegion(element, size);

    await press(element);

    expect(region.getAttribute("data-placement")).toBe("beside");
    expect(document.activeElement).toBe(firstLink());

    await press(element);
    size.visible = 140;
    await press(element);

    expect(region.getAttribute("data-placement")).toBe("above");
  });

  it("moves beside the end stack when the room above shrinks after it opened", async () => {
    const element = await collapsed();
    const size = { content: 140, visible: 140 };
    const region = sizeRegion(element, size);
    await press(element);
    expect(region.getAttribute("data-placement")).toBe("above");
    expect(observers.isObserved(region)).toBe(true);

    size.visible = 80;
    observers.trigger();

    expect(region.getAttribute("data-placement")).toBe("beside");
  });

  it("is clear of the readout when it starts a gap after the readout's end edge", async () => {
    const { element, region } = await inChrome(true);

    await press(element);

    expect(region.getAttribute("data-readout-clear")).toBe("true");
  });

  it.each([
    [GAP - 1, false],
    [GAP, true],
  ])("is clear of a readout %s px before it: %s", async (distance, clear) => {
    const { element, region } = await inChrome(true);
    mockRect(region, {
      ...POPOVER,
      left: READOUT.left + READOUT.width + distance,
    });

    await press(element);

    expect(region.hasAttribute("data-readout-clear")).toBe(clear);
  });

  it("is clear when there is no readout to share width with", async () => {
    const { element, region } = await inChrome(false);

    await press(element);

    expect(region.getAttribute("data-readout-clear")).toBe("true");
  });

  it("is clear of the bar when there is none", async () => {
    const none = await inChrome(false);
    await press(none.element);
    expect(none.region.getAttribute("data-bar-clear")).toBe("true");
  });

  it.each([
    [GAP - 1, false],
    [GAP, true],
  ])("is clear of a bar %s px before it: %s", async (distance, clear) => {
    const bar = { left: 12, top: 72, width: 360, height: 64 };
    const { element, region } = await inChrome(false, bar);
    mockRect(region, { ...POPOVER, left: bar.left + bar.width + distance });

    await press(element);

    expect(region.hasAttribute("data-bar-clear")).toBe(clear);
  });

  it("measures again when the popover, the readout or the chrome changes size", async () => {
    const { element, region, slot, chrome } = await inChrome(true);
    await press(element);
    for (const watched of [region, slot, chrome]) {
      expect(observers.isObserved(watched)).toBe(true);
    }

    mockRect(slot, { ...READOUT, width: POPOVER.left });
    observers.trigger();
    expect(region.hasAttribute("data-readout-clear")).toBe(false);

    mockRect(slot, READOUT);
    observers.trigger();
    expect(region.getAttribute("data-readout-clear")).toBe("true");
  });

  it("measures again when the readout has slid sideways, and for no other transition", async () => {
    const { element, region, slot } = await inChrome(true);
    await press(element);
    const inner = slot.appendChild(document.createElement("span"));
    mockRect(slot, { ...READOUT, left: POPOVER.left });

    endTransition(slot, "opacity");
    endTransition(inner, "transform");
    expect(region.getAttribute("data-readout-clear")).toBe("true");

    endTransition(slot, "transform");
    expect(region.hasAttribute("data-readout-clear")).toBe(false);
  });

  describe("the cue that says there are more credits below", () => {
    const cue = (element: CreditsElement) =>
      element.querySelector('[data-testid="credits-more"]');

    it("says what there is to scroll to as it opens, as the list scrolls and as the room changes", async () => {
      const element = await collapsed();
      const size = { content: 300, visible: 140 };
      const region = sizeRegion(element, size);
      await press(element);
      expect(region.dataset.scrollMore).toBe("below");
      expect(region.contains(cue(element))).toBe(true);
      expect(cue(element)?.getAttribute("aria-hidden")).toBe("true");

      region.scrollTop = 160;
      region.dispatchEvent(new Event("scroll"));
      expect(region.dataset.scrollMore).toBe("above");

      region.scrollTop = 0;
      size.visible = 300;
      observers.trigger();
      expect(region.dataset.scrollMore).toBe("none");
    });

    it("watches the list only while the popover is open", async () => {
      const element = await collapsed();
      const region = sizeRegion(element, { content: 300, visible: 140 });
      expect(region.dataset.scrollMore).toBeUndefined();

      await press(element);
      expect(observers.isObserved(region)).toBe(true);

      await press(element);
      expect(observers.isObserved(region)).toBe(false);
    });
  });

  it("observes and listens for nothing while it is closed", async () => {
    const { element, region, slot } = await inChrome(true);
    expect(observers.active).toBe(0);
    await press(element);
    expect(observers.active).toBeGreaterThan(0);

    await press(element);
    mockRect(slot, { ...READOUT, left: POPOVER.left });
    endTransition(slot, "transform");

    expect(observers.active).toBe(0);
    expect(region.getAttribute("data-readout-clear")).toBe("true");
  });

  it("observes nothing once it has left the page", async () => {
    const { element } = await inChrome(true);
    await press(element);

    element.remove();

    expect(observers.active).toBe(0);
  });
});

describe("the credits popover settling", () => {
  const FRAME_MS = 20;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("is not settled as it opens, and is a frame later", async () => {
    const element = await collapsed();
    await press(element);
    expect(popover(element).hasAttribute("data-settled")).toBe(false);

    vi.advanceTimersByTime(FRAME_MS);

    expect(popover(element).getAttribute("data-settled")).toBe("true");
  });

  it("is not settled again once it closes and opens again", async () => {
    const element = await collapsed();
    await press(element);
    vi.advanceTimersByTime(FRAME_MS);

    await press(element);
    expect(popover(element).hasAttribute("data-settled")).toBe(false);
    await press(element);
    expect(popover(element).hasAttribute("data-settled")).toBe(false);
  });

  it("never settles with reduced motion", async () => {
    const element = await collapsed({ reducedMotion: true });
    await press(element);

    vi.advanceTimersByTime(FRAME_MS);

    expect(popover(element).hasAttribute("data-settled")).toBe(false);
  });

  it("does not settle when it closes within the frame", async () => {
    const element = await collapsed();
    await press(element);
    await press(element);

    vi.advanceTimersByTime(FRAME_MS);

    expect(popover(element).hasAttribute("data-settled")).toBe(false);
  });
});
