// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  createFakeServices,
  FakeMessageCatalog,
  formatMessage,
  type SearchResult,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { mirroredInRtl } from "../../ui/Icon/Icon.css";
import { commandsLeftOutWhenNarrow } from "./SearchPill.css";
import type { SearchPillElement } from "./SearchPillElement";
import { searchPillContent } from "./searchPillContent";
import type { SearchPillCommands } from "./searchPillProps";
import { SUGGEST_DEBOUNCE_MS } from "./suggestionsSession";

const tags = definePrivateElements();

const CAPE_TOWN: SearchResult = {
  id: "ct",
  label: "Cape Town",
  secondaryLabel: "Western Cape, South Africa",
  center: { lat: -33.9249, lng: 18.4241 },
};
const CAPRICORN: SearchResult = {
  id: "cp",
  label: "Capricorn",
  center: { lat: -23.9, lng: 29.4 },
};
const CAPE_AGULHAS: SearchResult = {
  id: "ca",
  label: "Cape Agulhas",
  secondaryLabel: "Western Cape",
  center: { lat: -34.83, lng: 20.0 },
};

type Services = ReturnType<typeof createFakeServices>;

interface Mounted {
  readonly element: SearchPillElement;
  readonly services: Services;
  readonly onSelect: ReturnType<typeof vi.fn<(result: SearchResult) => void>>;
  /** What the pill has announced, as text, in order. */
  readonly spoken: string[];
}

interface MountOptions {
  readonly services?: Services;
  readonly getBias?: () => Bounds | undefined;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
  /** A request already waiting when the pill is drawn for the first time. */
  readonly request?: { readonly id: number; readonly text: string };
  readonly onRequestTaken?: (id: number) => void;
  /** The Commands button's opener and shortcut, when the pill is to offer it. */
  readonly commands?: SearchPillCommands;
  readonly onClear?: (result: SearchResult) => void;
}

/** A pill made as `searchPillPart` makes it: every property handed over, then drawn. */
async function mountPill({
  services = createFakeServices(),
  getBias,
  onFocus,
  onBlur,
  request,
  onRequestTaken,
  onClear,
  commands,
}: MountOptions = {}): Promise<Mounted> {
  const spoken: string[] = [];
  const onSelect = vi.fn<(result: SearchResult) => void>();
  const element = document.createElement(tags.search) as SearchPillElement;
  element.content = searchPillContent(services.messages, "Search");
  element.searchProvider = services.search;
  element.suggestionProvider = services.suggestions;
  element.messages = services.messages;
  element.announce = (said) => {
    spoken.push(
      typeof said === "string" ? said : formatMessage(services.messages, said),
    );
  };
  element.getBias = getBias;
  element.onSelect = onSelect;
  element.onFocus = onFocus;
  element.onBlur = onBlur;
  element.onRequestTaken = onRequestTaken;
  element.onClear = onClear;
  element.commands = commands;
  if (request !== undefined) {
    element.request = request;
  }
  await mountElement(element);
  return { element, services, onSelect, spoken };
}

/** Lets timers that are due, promises and the element's own draw all finish. */
async function settle(element: SearchPillElement): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await element.updateComplete;
}

const input = () =>
  screen.getByTestId("location-search-input") as HTMLInputElement;
const listbox = () => screen.getByTestId("location-search-results");
const options = () => within(listbox()).queryAllByRole("option");
const panel = () => screen.getByTestId("location-search-panel");
const searchButton = () => screen.getByRole("button", { name: "Search" });
const clearButton = () =>
  screen.queryByRole("button", { name: "Clear search" });
const activeId = () => input().getAttribute("aria-activedescendant");
const expanded = () => input().getAttribute("aria-expanded");
const optionTexts = () => options().map((option) => option.textContent);

/** The user actions, each followed by everything the element does in answer. */
function user(element: SearchPillElement) {
  return {
    /** Returns false when the key's default action was prevented. */
    async press(key: string, init: KeyboardEventInit = {}): Promise<boolean> {
      const notPrevented = fireEvent.keyDown(input(), { key, ...init });
      await settle(element);
      return notPrevented;
    },
    async type(text: string): Promise<void> {
      fireEvent.input(input(), { target: { value: text } });
      await settle(element);
    },
    /** Types the text, presses Enter and lets the search settle. */
    async search(text: string): Promise<void> {
      fireEvent.input(input(), { target: { value: text } });
      fireEvent.keyDown(input(), { key: "Enter" });
      await settle(element);
    },
    async focus(target: HTMLElement): Promise<void> {
      target.focus();
      await settle(element);
    },
    async click(target: HTMLElement): Promise<void> {
      fireEvent.click(target);
      await settle(element);
    },
    /** Types the text and lets the suggestions' pause and request finish. */
    async typeAndWait(text: string): Promise<void> {
      fireEvent.input(input(), { target: { value: text } });
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
      await settle(element);
    },
  };
}

describe("the private search pill element", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    unmountElements();
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  describe("structure", () => {
    it("is a named search landmark holding a named combobox, drawn in the light DOM", async () => {
      const { element } = await mountPill();

      const landmark = screen.getByRole("search", { name: "Search" });
      expect(landmark.parentElement).toBe(element);
      expect(landmark.getAttribute("data-testid")).toBe("search-pill");
      expect(landmark.getAttribute("data-chrome")).toBe("search-pill");
      const combobox = within(landmark).getByRole("combobox", {
        name: "Search places",
      });
      expect(combobox).toBe(input());
      expect(combobox.getAttribute("placeholder")).toBe("Search places");
      expect(combobox.getAttribute("aria-autocomplete")).toBe("list");
      expect(combobox.getAttribute("aria-expanded")).toBe("false");
      expect(combobox.hasAttribute("aria-activedescendant")).toBe(false);
      expect(combobox.getAttribute("autocomplete")).toBe("off");
      expect(combobox.getAttribute("autocapitalize")).toBe("off");
      expect(combobox.getAttribute("spellcheck")).toBe("false");
      expect(combobox.getAttribute("enterkeyhint")).toBe("search");
      expect(element.shadowRoot).toBeNull();
    });

    it("names the landmark with the name it was given", async () => {
      const { element } = await mountPill();

      element.content = {
        ...searchPillContent(new FakeMessageCatalog(), "Search, Map A"),
      };
      await element.updateComplete;

      expect(
        screen.getByRole("search", { name: "Search, Map A" }),
      ).toBeTruthy();
    });

    it("points aria-controls at the listbox, which is in the same tree, even while it is empty", async () => {
      await mountPill();

      const id = input().getAttribute("aria-controls");
      expect(id).toBeTruthy();
      expect(document.getElementById(id as string)).toBe(listbox());
      expect(listbox().getAttribute("role")).toBe("listbox");
    });

    it("marks the chrome and the panel", async () => {
      await mountPill();

      expect(panel().getAttribute("data-chrome")).toBe("search-results");
    });

    it("exposes its input, which is the same node on every draw", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const before = element.input;

      await user(element).search("cap");

      expect(before).toBe(input());
      expect(element.input).toBe(before);
    });

    it("has no element before it draws", () => {
      const element = document.createElement(tags.search) as SearchPillElement;

      expect(element.input).toBeNull();
    });

    it("adds no live regions of its own and sets no inline styles", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.failWith("invalid");

      await user(element).search("cape");

      expect(
        element.querySelector('[role="status"], [role="alert"], [aria-live]'),
      ).toBeNull();
      expect(element.querySelectorAll("[style]")).toHaveLength(0);
      expect(element.hasAttribute("style")).toBe(false);
    });

    it("gives two pills on one page their own listbox ids, so each combobox reaches its own list", async () => {
      const first = await mountPill();
      const second = await mountPill();

      expect(first.element.querySelector("[role=listbox]")?.id).not.toBe(
        second.element.querySelector("[role=listbox]")?.id,
      );
      expect(first.element.input?.getAttribute("aria-controls")).toBe(
        first.element.querySelector("[role=listbox]")?.id,
      );
      expect(second.element.input?.getAttribute("aria-controls")).toBe(
        second.element.querySelector("[role=listbox]")?.id,
      );
    });

    it("draws again when its words change, and shows them", async () => {
      const { element } = await mountPill();
      const af = new FakeMessageCatalog({
        language: "af",
        overrides: {
          "tools.search.places": "Soek plekke",
          "tools.search.nothingMatched": "Niks het gepas nie.",
        },
      });

      element.content = searchPillContent(af, "Soek");
      await element.updateComplete;
      await user(element).search("zzzz");

      expect(input().getAttribute("placeholder")).toBe("Soek plekke");
      expect(input().getAttribute("aria-label")).toBe("Soek plekke");
      expect(screen.getByText("Niks het gepas nie.")).toBeTruthy();
    });
  });

  describe("showing results", () => {
    it("lists labels and secondary labels as options and expands the combobox", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);

      await user(element).search("cap");

      expect(expanded()).toBe("true");
      const found = options();
      expect(found).toHaveLength(2);
      expect(found[0]?.textContent).toContain("Cape Town");
      expect(found[0]?.textContent).toContain("Western Cape, South Africa");
      expect(found[1]?.textContent).toBe("Capricorn");
      expect(
        found.every((o) => o.getAttribute("aria-selected") === "false"),
      ).toBe(true);
      expect(panel().hidden).toBe(false);
      expect(listbox().getAttribute("aria-label")).toBe("Search results");
    });

    it("gives each option an id inside the same tree, and names the active one in aria-activedescendant", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await user(element).search("cap");

      await user(element).press("ArrowDown");

      const target = document.getElementById(activeId() as string);
      expect(target).toBe(options()[0]);
      expect(new Set(options().map((o) => o.id)).size).toBe(2);
    });

    it("never takes focus from the input", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cap");

      await act.press("ArrowDown");
      await act.press("ArrowDown");

      expect(document.activeElement).toBe(input());
      expect(listbox().contains(document.activeElement)).toBe(false);
    });

    it("hides the panel when there is nothing to show", async () => {
      await mountPill();

      expect(panel().hidden).toBe(true);
    });

    it("shows one result as a list of one, and goes nowhere, while the box has no focus", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPRICORN]);

      await user(element).search("capricorn");

      expect(optionTexts()).toEqual(["Capricorn"]);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("renders only the latest results when typing continues", async () => {
      const { element, services } = await mountPill();
      const first = services.fakes.search.holdNext();
      const second = services.fakes.search.holdNext();
      const act = user(element);
      await act.search("ca");
      await act.search("cap");

      second.resolve([CAPRICORN, CAPE_AGULHAS]);
      await settle(element);
      first.resolve([CAPE_TOWN, CAPRICORN]);
      await settle(element);

      expect(optionTexts()).toEqual(["Capricorn", "Cape AgulhasWestern Cape"]);
    });

    it("announces the number of results", async () => {
      const { element, services, spoken } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);

      await user(element).search("cap");

      expect(spoken.at(-1)).toBe("2 results");
    });

    it("passes the bias, read when the search is submitted, to the provider", async () => {
      const bias = { south: -34, west: 18, north: -33, east: 19 };
      const getBias = vi.fn(() => bias);
      const { element, services } = await mountPill({ getBias });
      const act = user(element);
      await act.type("cap");
      expect(getBias).not.toHaveBeenCalled();

      await act.press("Enter");

      expect(getBias).toHaveBeenCalledTimes(1);
      expect(services.fakes.search.searchCalls[0]?.options?.bias).toBe(bias);
    });

    it("isolates each place name, so a name in another script keeps its order", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cap");

      const names = options()[0]?.querySelectorAll("bdi") ?? [];

      expect([...names].map((name) => name.textContent)).toEqual([
        "Cape Town",
        "Western Cape, South Africa",
      ]);
    });

    it("lists many results, each its own option, and none of them selected", async () => {
      const { element, services } = await mountPill();
      const many = Array.from({ length: 12 }, (_, index) => ({
        id: `place-${index}`,
        label: `Place ${index}`,
        center: { lat: index, lng: index },
      }));
      services.fakes.search.setDefaultResults(many);

      await user(element).search("place");

      expect(options()).toHaveLength(12);
      expect(new Set(options().map((option) => option.id)).size).toBe(12);
    });
  });

  describe("submitting", () => {
    it("sends nothing while the user types, and keeps the panel closed", async () => {
      const { element, services } = await mountPill();
      const act = user(element);
      await act.focus(input());
      await act.type("ca");
      await act.type("cape");

      await vi.advanceTimersByTimeAsync(5000);

      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(expanded()).toBe("false");
    });

    it("Enter with no active option searches for the text, opens the list and prevents the default", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.type("cape");

      const notPrevented = await act.press("Enter");

      expect(notPrevented).toBe(false);
      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cape",
      ]);
      expect(expanded()).toBe("true");
      expect(options()).toHaveLength(2);
    });

    it("has a named Search button after the input that searches and keeps focus in the input", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.type("cape");
      expect(
        input().compareDocumentPosition(searchButton()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(fireEvent.mouseDown(searchButton())).toBe(false);
      await act.focus(searchButton());

      await act.click(searchButton());

      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(expanded()).toBe("true");
      expect(document.activeElement).toBe(input());
    });

    it("treats text of only spaces as too short to search", async () => {
      const { element } = await mountPill();

      await user(element).type("   ");

      expect(searchButton().getAttribute("aria-disabled")).toBe("true");
    });

    it("lets a mouse press in the box itself through, so the box takes focus and a caret", async () => {
      await mountPill();

      expect(fireEvent.mouseDown(input())).toBe(true);
    });

    it("marks the Search button unavailable until there is enough text, and a click on it searches nothing", async () => {
      const { element, services } = await mountPill();
      const act = user(element);
      expect(searchButton().getAttribute("aria-disabled")).toBe("true");

      await act.click(searchButton());
      await act.type("c");

      expect(searchButton().getAttribute("aria-disabled")).toBe("true");
      await act.click(searchButton());
      expect(services.fakes.search.searchCalls).toHaveLength(0);

      await act.type("ca");

      expect(searchButton().hasAttribute("aria-disabled")).toBe(false);
      await act.click(searchButton());
      expect(services.fakes.search.searchCalls).toHaveLength(1);
    });

    it("shows the Search button as busy while the search is under way, and a click on it asks again for nothing", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.holdNext();
      const act = user(element);
      await act.search("cape");

      expect(searchButton().getAttribute("aria-busy")).toBe("true");
      await act.click(searchButton());

      expect(services.fakes.search.searchCalls).toHaveLength(1);
    });

    it("is not busy before a search, and again when it has finished", async () => {
      const { element, services } = await mountPill();
      const held = services.fakes.search.holdNext();
      const act = user(element);
      await act.type("cape");
      expect(searchButton().hasAttribute("aria-busy")).toBe(false);
      await act.press("Enter");
      expect(searchButton().getAttribute("aria-busy")).toBe("true");

      held.resolve([CAPE_TOWN, CAPRICORN]);
      await settle(element);

      expect(searchButton().hasAttribute("aria-busy")).toBe(false);
    });

    it("hides the old results as soon as the text changes", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      expect(expanded()).toBe("true");

      await act.type("capr");

      expect(expanded()).toBe("false");
    });
  });

  describe("text states", () => {
    it("says Searching... while waiting, with an open panel and no options", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.holdNext();

      await user(element).search("cape");

      expect(expanded()).toBe("true");
      expect(screen.getByText("Searching...")).toBeTruthy();
      expect(options()).toHaveLength(0);
    });

    it("says when nothing matched", async () => {
      const { element } = await mountPill();

      await user(element).search("zzzz");

      expect(screen.getByText("Nothing matched that search.")).toBeTruthy();
      expect(screen.queryByText("Searching...")).toBeNull();
      expect(screen.queryByTestId("location-search-retry")).toBeNull();
    });

    it.each([
      ["network", "Search service not reachable. Check your connection."],
      ["rate-limited", "Too many searches. Wait a moment."],
      ["invalid", "Search failed. Try again."],
    ] as const)(
      "shows what is announced for a %s failure, with Try again",
      async (kind, said) => {
        const { element, services } = await mountPill();
        services.fakes.search.failWith(kind);

        await user(element).search("cape");

        expect(
          screen.getByTestId("location-search-panel").textContent,
        ).toContain(said);
        expect(screen.getByTestId("location-search-retry").textContent).toBe(
          "Try again",
        );
        expect(options()).toHaveLength(0);
      },
    );

    it("says offline for a search that got no answer while the device says it is offline", async () => {
      const { element, services } = await mountPill();
      element.online = false;
      services.fakes.search.failWith("network");

      await user(element).search("cape");

      expect(screen.getByTestId("location-search-panel").textContent).toContain(
        "You seem to be offline. Check your connection.",
      );
    });

    it("retries when Try again is pressed and keeps focus in the input", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.failWith("invalid");
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      services.fakes.search.clearFailure();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const retry = screen.getByTestId("location-search-retry");
      expect(fireEvent.mouseDown(retry)).toBe(false);
      await act.focus(retry);

      await act.click(retry);

      expect(optionTexts()).toEqual([
        "Cape TownWestern Cape, South Africa",
        "Capricorn",
      ]);
      expect(document.activeElement).toBe(input());
      expect(screen.queryByTestId("location-search-retry")).toBeNull();
    });

    it("lets a keyboard user Tab to Try again without closing the panel", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.failWith("invalid");
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      const retry = screen.getByTestId("location-search-retry");

      await act.focus(retry);

      expect(screen.getByTestId("location-search-retry")).toBe(retry);
      expect(expanded()).toBe("true");
    });
  });

  describe("keyboard", () => {
    async function withResults() {
      const mounted = await mountPill();
      mounted.services.fakes.search.setDefaultResults([
        CAPE_TOWN,
        CAPRICORN,
        CAPE_AGULHAS,
      ]);
      const act = user(mounted.element);
      await act.focus(input());
      await act.search("cap");
      return { ...mounted, act };
    }

    it("ArrowDown moves the active option and wraps", async () => {
      const { act } = await withResults();

      expect(await act.press("ArrowDown")).toBe(false);
      expect(activeId()).toBe(options()[0]?.id);
      expect(options()[0]?.getAttribute("aria-selected")).toBe("true");
      await act.press("ArrowDown");
      expect(activeId()).toBe(options()[1]?.id);
      expect(options()[0]?.getAttribute("aria-selected")).toBe("false");
      await act.press("ArrowDown");
      await act.press("ArrowDown");
      expect(activeId()).toBe(options()[0]?.id);
    });

    it("ArrowUp starts at the last option and wraps", async () => {
      const { act } = await withResults();

      expect(await act.press("ArrowUp")).toBe(false);
      expect(activeId()).toBe(options()[2]?.id);
      await act.press("ArrowUp");
      expect(activeId()).toBe(options()[1]?.id);
      await act.press("ArrowUp");
      await act.press("ArrowUp");
      expect(activeId()).toBe(options()[2]?.id);
    });

    it("marks the active option with a chevron as well as selection, flipped in right-to-left text", async () => {
      const { act } = await withResults();
      expect(options()[0]?.querySelector("svg")).toBeNull();

      await act.press("ArrowDown");

      const chevron = options()[0]?.querySelector("svg");
      expect(chevron).not.toBeNull();
      expect(chevron?.getAttribute("aria-hidden")).toBe("true");
      expect(chevron?.getAttribute("class")).toContain(mirroredInRtl);
      expect(options()[1]?.querySelector("svg")).toBeNull();
    });

    it("ArrowDown reopens a list closed with Escape and activates the first option", async () => {
      const { act } = await withResults();
      await act.press("Escape");
      expect(expanded()).toBe("false");

      await act.press("ArrowDown");

      expect(expanded()).toBe("true");
      expect(activeId()).toBe(options()[0]?.id);
    });

    it("ArrowUp reopens a closed list on the last option", async () => {
      const { act } = await withResults();
      await act.press("Escape");

      await act.press("ArrowUp");

      expect(expanded()).toBe("true");
      expect(activeId()).toBe(options()[2]?.id);
    });

    it("ArrowDown opens the text panel when the search found nothing, without an active option", async () => {
      const { element } = await mountPill();
      const act = user(element);
      await act.search("zzzz");
      await act.press("Escape");

      expect(await act.press("ArrowDown")).toBe(false);

      expect(expanded()).toBe("true");
      expect(activeId()).toBeNull();
    });

    it("leaves the arrow keys alone when there is no search", async () => {
      const { element } = await mountPill();
      const act = user(element);

      expect(await act.press("ArrowDown")).toBe(true);
      expect(await act.press("ArrowUp")).toBe(true);
    });

    it.each(["Home", "End"])(
      "%s is left to the browser to move the caret, and returns visual focus to the input",
      async (key) => {
        const { act } = await withResults();
        await act.press("ArrowDown");
        expect(activeId()).not.toBeNull();

        expect(await act.press(key)).toBe(true);

        expect(activeId()).toBeNull();
        expect(expanded()).toBe("true");
        expect(
          options().every((o) => o.getAttribute("aria-selected") === "false"),
        ).toBe(true);
      },
    );

    it("Enter selects the active option and fills the input with its label", async () => {
      const { act, onSelect } = await withResults();
      await act.press("ArrowDown");
      await act.press("ArrowDown");

      expect(await act.press("Enter")).toBe(false);

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect(input().value).toBe("Capricorn");
      expect(expanded()).toBe("false");
      expect(activeId()).toBeNull();
      expect(document.activeElement).toBe(input());
    });

    it("does not search again for the label that was just selected", async () => {
      const { act, services } = await withResults();
      const before = services.fakes.search.searchCalls.length;
      await act.press("ArrowDown");
      await act.press("Enter");

      await vi.advanceTimersByTimeAsync(2000);

      expect(services.fakes.search.searchCalls).toHaveLength(before);
      expect(expanded()).toBe("false");
    });

    it("searches again when the user edits the text after selecting", async () => {
      const { act, services } = await withResults();
      await act.press("ArrowDown");
      await act.press("Enter");
      const before = services.fakes.search.searchCalls.length;

      await act.search("Cape Towns");

      expect(services.fakes.search.searchCalls).toHaveLength(before + 1);
    });

    it("Enter with no active option selects nothing and does not search the same text again", async () => {
      const { act, onSelect, services } = await withResults();

      await act.press("Enter");

      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(expanded()).toBe("true");
    });

    it("Enter reopens a list closed with Escape, without selecting or searching", async () => {
      const { act, onSelect, services } = await withResults();
      await act.press("ArrowDown");
      await act.press("Escape");
      expect(expanded()).toBe("false");

      await act.press("Enter");

      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(expanded()).toBe("true");
      expect(activeId()).toBeNull();
    });

    it("ignores keys pressed during IME composition", async () => {
      const { act, onSelect } = await withResults();
      await act.press("ArrowDown");

      expect(await act.press("Enter", { isComposing: true })).toBe(true);
      // Safari's key at the end of a composition.
      expect(await act.press("Enter", { keyCode: 229 })).toBe(true);

      expect(onSelect).not.toHaveBeenCalled();
    });

    it("Escape closes the list, a second Escape clears the text, and a third reaches the page", async () => {
      const { act } = await withResults();
      const reachedPage = vi.fn();
      document.addEventListener("keydown", reachedPage);
      try {
        await act.press("ArrowDown");
        reachedPage.mockClear();
        expect(await act.press("Escape")).toBe(false);
        expect(expanded()).toBe("false");
        expect(activeId()).toBeNull();
        expect(input().value).toBe("cap");

        expect(await act.press("Escape")).toBe(false);
        expect(input().value).toBe("");
        expect(reachedPage).not.toHaveBeenCalled();

        expect(await act.press("Escape")).toBe(true);
        expect(reachedPage).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener("keydown", reachedPage);
      }
    });

    it("typing resets the active option", async () => {
      const { act } = await withResults();
      await act.press("ArrowDown");

      await act.type("capr");

      expect(activeId()).toBeNull();
    });

    it("drops the active option when new results replace the list", async () => {
      const { act, services } = await withResults();
      await act.press("ArrowDown");
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);

      await act.search("capr");

      expect(options()).toHaveLength(2);
      expect(activeId()).toBeNull();
    });

    it("ignores other keys", async () => {
      const { act } = await withResults();

      expect(await act.press("a")).toBe(true);
      expect(await act.press("Tab")).toBe(true);
    });
  });

  describe("pointer", () => {
    it("selects an option on click without moving focus", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cap");
      const option = options()[1] as HTMLElement;
      expect(fireEvent.mouseDown(option)).toBe(false);

      await act.click(option);

      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect(input().value).toBe("Capricorn");
      expect(document.activeElement).toBe(input());
    });

    it("lets a press on the panel's own text through, as it always did", async () => {
      const { element } = await mountPill();
      await user(element).search("zzzz");

      expect(
        fireEvent.mouseDown(screen.getByText("Nothing matched that search.")),
      ).toBe(true);
    });
  });

  describe("clear button", () => {
    it("appears only when there is text", async () => {
      const { element } = await mountPill();
      expect(clearButton()).toBeNull();

      await user(element).type("c");

      expect(clearButton()).not.toBeNull();
    });

    it("empties the box, closes the list and returns focus to the input", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.search("cape");
      const clear = clearButton() as HTMLElement;
      expect(fireEvent.mouseDown(clear)).toBe(false);

      await act.click(clear);

      expect(input().value).toBe("");
      expect(expanded()).toBe("false");
      expect(options()).toHaveLength(0);
      expect(document.activeElement).toBe(input());
      expect(clearButton()).toBeNull();
    });
  });

  describe("clearing a picked place", () => {
    async function picked() {
      const onClear = vi.fn<(result: SearchResult) => void>();
      const { element, services } = await mountPill({ onClear });
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.search("cape");
      await act.press("ArrowDown");
      await act.press("Enter");
      return { act, onClear, element };
    }

    it("tells its parent when the Clear button empties the place a pick filled in", async () => {
      const { act, onClear } = await picked();
      await act.click(clearButton() as HTMLElement);
      expect(input().value).toBe("");
      expect(onClear).toHaveBeenCalledExactlyOnceWith(CAPE_TOWN);
    });

    it("tells its parent when Escape empties it", async () => {
      const { act, onClear } = await picked();
      await act.press("Escape");
      expect(input().value).toBe("");
      expect(onClear).toHaveBeenCalledTimes(1);
    });

    it("says nothing when the text was typed, or edited after the pick", async () => {
      const { act, onClear } = await picked();
      await act.type("Cape Town 2");
      await act.click(clearButton() as HTMLElement);
      await act.type("abc");
      await act.press("Escape");
      expect(onClear).not.toHaveBeenCalled();
    });

    it("clears quietly when its parent asked for nothing", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.search("cape");
      await act.press("ArrowDown");
      await act.press("Enter");
      await act.click(clearButton() as HTMLElement);
      expect(input().value).toBe("");
    });
  });

  describe("focus", () => {
    it("tells its parent when the input gains and loses focus", async () => {
      const onFocus = vi.fn();
      const onBlur = vi.fn();
      const { element } = await mountPill({ onFocus, onBlur });
      const outside = document.createElement("button");
      document.body.append(outside);
      const act = user(element);

      await act.focus(input());
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onBlur).not.toHaveBeenCalled();
      await act.focus(outside);

      expect(onBlur).toHaveBeenCalledTimes(1);
      expect(onFocus).toHaveBeenCalledTimes(1);
    });

    it("tells its parent the input lost focus even when focus moves to a button of the pill", async () => {
      const onBlur = vi.fn();
      const { element, services } = await mountPill({ onBlur });
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");

      await act.focus(clearButton() as HTMLElement);

      expect(onBlur).toHaveBeenCalledTimes(1);
    });

    it("works with no parent callbacks", async () => {
      const { element } = await mountPill();
      const act = user(element);

      await act.focus(input());
      input().blur();
      await settle(element);

      expect(document.activeElement).not.toBe(input());
    });

    it("closes the list when focus leaves the search", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const outside = document.createElement("button");
      document.body.append(outside);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      expect(expanded()).toBe("true");

      await act.focus(outside);

      expect(expanded()).toBe("false");
    });

    it("keeps the list open when focus moves to the clear button", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");

      await act.focus(clearButton() as HTMLElement);

      expect(expanded()).toBe("true");
    });

    it("shows the results again when the input regains focus", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const outside = document.createElement("button");
      document.body.append(outside);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      await act.focus(outside);

      await act.focus(input());

      expect(expanded()).toBe("true");
      expect(options()).toHaveLength(2);
    });
  });

  describe("coordinates", () => {
    const JOHANNESBURG = {
      id: "coordinates:-26.20410,28.04730",
      label: "Coordinates 26.20410° S, 28.04730° E",
      center: { lat: -26.2041, lng: 28.0473 },
    };

    it("goes straight to a coordinate pair, which is one result, without asking the geocoder", async () => {
      const { element, services, onSelect } = await mountPill();
      const act = user(element);
      await act.focus(input());

      await act.search("-26.2041, 28.0473");

      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(JOHANNESBURG);
      expect(options()).toHaveLength(0);
      expect(expanded()).toBe("false");
    });

    it("fills the box with the place's name, as picking from a list does", async () => {
      const { element } = await mountPill();
      const act = user(element);
      await act.focus(input());

      await act.search("26.2041S 28.0473E");

      expect(input().value).toBe(JOHANNESBURG.label);
    });

    it("names the place it went to, once, instead of counting results", async () => {
      const { element, spoken } = await mountPill();
      const act = user(element);
      await act.focus(input());

      await act.search("-26.2041, 28.0473");

      expect(spoken).toEqual([
        "Showing Coordinates 26.20410° S, 28.04730° E on the map.",
      ]);
    });

    it("keeps focus in the box and says nothing about searching or a missing match", async () => {
      const { element } = await mountPill();
      const act = user(element);
      await act.focus(input());

      await act.search("-26.2041 28.0473");

      expect(document.activeElement).toBe(input());
      expect(panel().textContent).not.toContain("Searching");
      expect(panel().textContent).not.toContain("Nothing matched");
    });

    it("keeps the list shut even when suggestions were showing for the text before", async () => {
      const { element, services } = await mountPill();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.typeAndWait("cap");
      expect(options()).toHaveLength(1);

      await act.search("-26.2041, 28.0473");

      expect(expanded()).toBe("false");
    });
  });

  describe("a request from outside", () => {
    it("fills the box, searches as Enter would and reports the request taken", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const taken: number[] = [];
      element.onRequestTaken = (id) => taken.push(id);

      element.request = { id: 4, text: "cape" };
      await settle(element);
      await settle(element);

      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(input().value).toBe("Cape Town");
      expect(taken).toEqual([4]);
    });

    it("acts on each request once, however often the box is drawn", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const taken: number[] = [];
      element.onRequestTaken = (id) => taken.push(id);

      element.request = { id: 7, text: "cap" };
      await settle(element);
      await settle(element);
      element.request = { id: 7, text: "cap" };
      element.requestUpdate();
      await settle(element);
      await settle(element);

      expect(taken).toEqual([7]);
      expect(services.fakes.search.searchCalls).toHaveLength(1);
    });

    it("drops the request unsearched when the box has left the page before it can act", async () => {
      const { element, services } = await mountPill();
      const taken: number[] = [];
      element.onRequestTaken = (id) => taken.push(id);

      element.request = { id: 9, text: "cape" };
      element.remove();
      await settle(element);

      expect(taken).toEqual([9]);
      expect(services.fakes.search.searchCalls).toHaveLength(0);
    });

    it("drops a request that was already waiting when the box came into the page, without searching it", async () => {
      const taken: number[] = [];
      const services = createFakeServices();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const { element } = await mountPill({
        services,
        request: { id: 3, text: "cape" },
        onRequestTaken: (id) => taken.push(id),
      });
      await settle(element);

      expect(taken).toEqual([3]);
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(input().value).toBe("");
    });
  });

  describe("a search that finds one place", () => {
    it("goes to it on Enter: the host is told, the box shows its name and no list opens", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());

      await act.search("cape");

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(input().value).toBe("Cape Town");
      expect(options()).toHaveLength(0);
      expect(expanded()).toBe("false");
      expect(activeId()).toBeNull();
      expect(document.activeElement).toBe(input());
    });

    it("says where the map went, and not how many results there were", async () => {
      const { element, services, spoken } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());

      await act.search("cape");

      expect(spoken).toEqual(["Showing Cape Town on the map."]);
    });

    it("goes to it from the Search button too, keeping focus in the box", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.type("cape");

      await act.click(searchButton());

      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(document.activeElement).toBe(input());
    });

    it("does not suggest anything more for the name it filled in", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      services.fakes.suggestions.setDefaultResults([CAPRICORN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");

      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);
      await settle(element);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
      expect(options()).toHaveLength(0);
    });

    it("searches again when the name is edited, and goes to the new only result", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      services.fakes.search.setDefaultResults([CAPRICORN]);

      await act.search("capricorn");

      expect(onSelect).toHaveBeenCalledTimes(2);
      expect(onSelect).toHaveBeenLastCalledWith(CAPRICORN);
    });

    it("shows the list instead when focus has moved on before the answer arrives", async () => {
      const { element, services, onSelect } = await mountPill();
      const held = services.fakes.search.holdNext();
      const outside = document.createElement("button");
      document.body.append(outside);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");
      await act.focus(outside);

      held.resolve([CAPE_TOWN]);
      await settle(element);

      expect(onSelect).not.toHaveBeenCalled();
      expect(input().value).toBe("cape");
      // The answer is kept as a list, which shows when the person comes back.
      await act.focus(input());
      expect(optionTexts()).toEqual(["Cape TownWestern Cape, South Africa"]);
    });

    it("goes only to the answer to the newest search when two single answers arrive out of order", async () => {
      const { element, services, onSelect } = await mountPill();
      const first = services.fakes.search.holdNext();
      const second = services.fakes.search.holdNext();
      const act = user(element);
      await act.focus(input());
      await act.search("ca");
      await act.search("cap");

      second.resolve([CAPRICORN]);
      await settle(element);
      first.resolve([CAPE_TOWN]);
      await settle(element);

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect(input().value).toBe("Capricorn");
    });

    it("searches again when Enter is pressed on the label it filled in, and goes there again", async () => {
      const { element, services, onSelect } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.search("cape");

      await act.press("Enter");

      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cape",
        "Cape Town",
      ]);
      expect(onSelect).toHaveBeenCalledTimes(2);
    });

    it("opens the list for several results and goes nowhere until one is chosen", async () => {
      const { element, services, onSelect, spoken } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.focus(input());

      await act.search("cap");

      expect(onSelect).not.toHaveBeenCalled();
      expect(options()).toHaveLength(2);
      expect(spoken).toEqual(["2 results"]);
    });

    it("says nothing matched when there is none, and goes nowhere", async () => {
      const { element, onSelect, spoken } = await mountPill();
      const act = user(element);
      await act.focus(input());

      await act.search("zzzz");

      expect(onSelect).not.toHaveBeenCalled();
      expect(spoken).toEqual(["No results"]);
    });
  });

  describe("suggestions", () => {
    async function withSuggestions(...results: SearchResult[]) {
      const mounted = await mountPill();
      mounted.services.fakes.suggestions.setDefaultResults(results);
      return { ...mounted, act: user(mounted.element) };
    }

    it("lists suggestions as options in a listbox named Suggestions, as the text is typed", async () => {
      const { act } = await withSuggestions(CAPE_TOWN, CAPRICORN);
      await act.focus(input());

      await act.typeAndWait("cap");

      expect(optionTexts()).toEqual([
        "Cape TownWestern Cape, South Africa",
        "Capricorn",
      ]);
      expect(listbox().getAttribute("aria-label")).toBe("Suggestions");
      expect(expanded()).toBe("true");
      expect(activeId()).toBeNull();
    });

    it("names the listbox for results again after a submitted search", async () => {
      const { act, services } = await withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.press("Enter");

      expect(listbox().getAttribute("aria-label")).toBe("Search results");
      expect(optionTexts()).toEqual(["Capricorn", "Cape AgulhasWestern Cape"]);
    });

    it("keeps the listbox closed when there are no suggestions", async () => {
      const { act } = await withSuggestions();
      await act.focus(input());

      await act.typeAndWait("zzz");

      expect(expanded()).toBe("false");
    });

    it("moves through the suggestions with the arrow keys and selects one with Enter", async () => {
      const { act, onSelect, services } = await withSuggestions(
        CAPE_TOWN,
        CAPRICORN,
      );
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.press("ArrowDown");
      await act.press("ArrowDown");
      expect(activeId()).toBe(options()[1]?.id);
      await act.press("Enter");

      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect(input().value).toBe("Capricorn");
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(expanded()).toBe("false");
    });

    it("keeps the active suggestion when a later answer still lists it", async () => {
      const { act, element, services } = await withSuggestions(
        CAPE_TOWN,
        CAPRICORN,
      );
      await act.focus(input());
      await act.typeAndWait("cap");
      const held = services.fakes.suggestions.holdNext();
      await act.typeAndWait("capr");
      await act.press("ArrowDown");
      await act.press("ArrowDown");
      expect(activeId()).toBe(options()[1]?.id);

      held.resolve([CAPE_TOWN, CAPRICORN, CAPE_AGULHAS]);
      await settle(element);

      expect(optionTexts()).toHaveLength(3);
      expect(activeId()).toBe(options()[1]?.id);
      await act.press("Enter");
      expect(input().value).toBe("Capricorn");
    });

    it("clears the active suggestion when a later answer no longer lists it", async () => {
      const { act, element, services } = await withSuggestions(
        CAPE_TOWN,
        CAPRICORN,
      );
      await act.focus(input());
      await act.typeAndWait("cap");
      const held = services.fakes.suggestions.holdNext();
      await act.typeAndWait("cape");
      await act.press("ArrowDown");
      await act.press("ArrowDown");

      held.resolve([CAPE_TOWN, CAPE_AGULHAS]);
      await settle(element);

      expect(activeId()).toBeNull();
    });

    it("selects a suggestion by tap without moving focus", async () => {
      const { act, onSelect } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.click(options()[0] as HTMLElement);

      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(document.activeElement).toBe(input());
    });

    it("does not suggest again for the label that picking filled in", async () => {
      const { act, services } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");
      await act.click(options()[0] as HTMLElement);
      const calls = services.fakes.suggestions.suggestCalls.length;

      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 3);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(calls);
      expect(expanded()).toBe("false");
    });

    it("asks nothing when the input loses focus before the text settles", async () => {
      const { element, services } = await mountPill();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.type("cap");

      input().blur();
      await settle(element);
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
    });

    it("asks nothing once the text has been submitted, even for text that settles afterwards", async () => {
      const { act, services } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.type("cap");

      await act.press("Enter");
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 3);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
    });

    it("keeps the geocoder's results when Enter is pressed while a suggestion request is still pending", async () => {
      const { act, element, services } = await withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      const held = services.fakes.suggestions.holdNext();
      await act.focus(input());
      await act.typeAndWait("cap");
      await act.press("Enter");

      held.resolve([CAPE_TOWN]);
      await settle(element);

      expect(listbox().getAttribute("aria-label")).toBe("Search results");
      expect(optionTexts()).toEqual(["Capricorn", "Cape AgulhasWestern Cape"]);
    });

    it("suggests again when the picked label is edited", async () => {
      const { act, services } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");
      await act.click(options()[0] as HTMLElement);

      await act.typeAndWait("Cape Tow");

      expect(services.fakes.suggestions.suggestCalls.at(-1)?.query).toBe(
        "Cape Tow",
      );
      expect(options()).toHaveLength(1);
    });

    it("submits the text to the geocoder when Enter is pressed with no suggestion active", async () => {
      const { act, services, onSelect } = await withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.press("Enter");

      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cap",
      ]);
    });

    it("submits the text with the Search button too", async () => {
      const { act, services } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.click(searchButton());

      expect(services.fakes.search.searchCalls).toHaveLength(1);
    });

    it("closes the list with Escape and opens it again with the next character", async () => {
      const { act } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.press("Escape");
      expect(expanded()).toBe("false");
      expect(input().value).toBe("cap");
      await act.typeAndWait("cape");

      expect(expanded()).toBe("true");
    });

    it("opens a closed list of suggestions with ArrowDown", async () => {
      const { act } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");
      await act.press("Escape");

      expect(await act.press("ArrowDown")).toBe(false);

      expect(expanded()).toBe("true");
    });

    it("leaves ArrowDown alone when there is nothing to show", async () => {
      const { act } = await withSuggestions();
      await act.type("ca");

      expect(await act.press("ArrowDown")).toBe(true);
    });

    it("hides the suggestions when the text is cut below the minimum", async () => {
      const { act } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.type("ca");

      expect(options()).toHaveLength(0);
      expect(expanded()).toBe("false");
    });

    it("clears the suggestions with the Clear button", async () => {
      const { act } = await withSuggestions(CAPE_TOWN);
      await act.focus(input());
      await act.typeAndWait("cap");

      await act.click(screen.getByTestId("location-search-clear"));

      expect(options()).toHaveLength(0);
      expect(input().value).toBe("");
    });

    it("works as before when the host supplies no suggestion provider", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      element.suggestionProvider = undefined;
      await element.updateComplete;
      const act = user(element);
      await act.focus(input());

      await act.typeAndWait("cape");
      expect(options()).toHaveLength(0);
      expect(expanded()).toBe("false");
      await act.press("Enter");

      expect(options()).toHaveLength(2);
    });

    it("starts suggesting when a provider is handed over after the pill is drawn", async () => {
      const services = createFakeServices();
      const { element } = await mountPill({ services });
      element.suggestionProvider = undefined;
      await element.updateComplete;
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.typeAndWait("cap");
      expect(options()).toHaveLength(0);

      element.suggestionProvider = services.suggestions;
      await settle(element);
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
      await settle(element);

      expect(optionTexts()).toEqual(["Cape TownWestern Cape, South Africa"]);
    });

    it("drops the active option when another list of the same length replaces the one it was in", async () => {
      const { act, element } = await withSuggestions(CAPE_TOWN);
      const other = createFakeServices();
      other.fakes.suggestions.setDefaultResults([CAPRICORN]);
      await act.focus(input());
      await act.typeAndWait("cap");
      await act.press("ArrowDown");
      expect(activeId()).toBe(options()[0]?.id);

      element.suggestionProvider = other.suggestions;
      await settle(element);
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
      await settle(element);

      expect(optionTexts()).toEqual(["Capricorn"]);
      expect(activeId()).toBeNull();
    });

    it("shows nothing and keeps Enter working when the provider fails", async () => {
      const { act, services } = await withSuggestions();
      services.fakes.suggestions.failWith("invalid");
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await act.focus(input());

      await act.typeAndWait("cape");
      expect(options()).toHaveLength(0);
      await act.press("Enter");

      expect(options()).toHaveLength(2);
    });

    it("says suggestions are unavailable once, through the announcer, when the provider keeps failing", async () => {
      const { act, services, spoken } = await withSuggestions();
      services.fakes.suggestions.failWith("rate-limited");
      await act.focus(input());

      await act.typeAndWait("cape");

      expect(spoken).toHaveLength(1);
      expect(spoken[0]).toMatch(/suggestions/i);
    });
  });

  describe("when it leaves the page", () => {
    it("drops an answer that arrives after it was removed: nothing is announced and nothing is gone to", async () => {
      const { element, services, onSelect, spoken } = await mountPill();
      const held = services.fakes.search.holdNext();
      const act = user(element);
      await act.focus(input());
      await act.search("cape");

      element.remove();
      held.resolve([CAPE_TOWN, CAPRICORN]);
      await vi.advanceTimersByTimeAsync(0);

      expect(spoken).toEqual([]);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("cancels the pause before a suggestion request when it was removed", async () => {
      const { element, services } = await mountPill();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.type("cap");

      element.remove();
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
    });

    it("forgets that it had focus, so it asks for no suggestions and shows no list when it is put back", async () => {
      const { element, services } = await mountPill();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      const act = user(element);
      await act.focus(input());
      await act.typeAndWait("cap");
      expect(expanded()).toBe("true");
      const calls = services.fakes.suggestions.suggestCalls.length;
      const parent = element.parentElement as HTMLElement;

      element.remove();
      parent.append(element);
      await settle(element);
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(calls);
      expect(expanded()).toBe("false");
      expect(options()).toHaveLength(0);
    });

    it("is not left busy by a search it dropped when it is put back", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.holdNext();
      const act = user(element);
      await act.search("cape");
      expect(searchButton().getAttribute("aria-busy")).toBe("true");
      const parent = element.parentElement as HTMLElement;

      element.remove();
      parent.append(element);
      await element.updateComplete;

      expect(searchButton().hasAttribute("aria-busy")).toBe(false);
      expect(input().value).toBe("cape");
      expect(screen.queryByText("Searching...")).toBeNull();
    });

    it("works again when it is put back, with the text it had", async () => {
      const { element, services } = await mountPill();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const act = user(element);
      await act.type("cap");
      const parent = element.parentElement as HTMLElement;

      element.remove();
      parent.append(element);
      await element.updateComplete;
      await act.focus(input());
      await act.press("Enter");

      expect(input().value).toBe("cap");
      expect(options()).toHaveLength(2);
    });
  });
  describe("the Commands button", () => {
    const given = (fallsBackToBar = false) => ({
      fallsBackToBar,
      keyShortcuts: "Control+K",
      onOpen: vi.fn(),
    });
    const commandsButton = () =>
      screen.queryByRole("button", { name: "Commands" });
    const buttonNames = () =>
      screen
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));

    it("is not drawn when the host offers no palette", async () => {
      await mountPill();

      expect(commandsButton()).toBeNull();
    });

    it("sits between the Clear and Search buttons, and shows with the box empty", async () => {
      const { element } = await mountPill({ commands: given() });
      expect(buttonNames()).toEqual(["Commands", "Search"]);

      await user(element).type("cap");

      expect(buttonNames()).toEqual(["Clear search", "Commands", "Search"]);
    });

    it("says it opens a dialog and names its shortcut, and is neither expanded nor pressed", async () => {
      await mountPill({ commands: given() });

      const button = screen.getByRole("button", { name: "Commands" });
      expect(button).toHaveAttribute("aria-haspopup", "dialog");
      expect(button).toHaveAttribute("aria-keyshortcuts", "Control+K");
      expect(button).not.toHaveAttribute("aria-expanded");
      expect(button).not.toHaveAttribute("aria-pressed");
    });

    it("takes focus, then opens the palette, on a press, so the palette can give focus back", async () => {
      const commands = given();
      await mountPill({ commands });
      const button = screen.getByRole("button", { name: "Commands" });
      commands.onOpen.mockImplementation(() =>
        expect(document.activeElement).toBe(button),
      );

      fireEvent.click(button);

      expect(commands.onOpen).toHaveBeenCalledOnce();
    });

    it("leaves the typed text and the search alone", async () => {
      const { element, services } = await mountPill({ commands: given() });
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await user(element).search("cap");

      fireEvent.click(screen.getByRole("button", { name: "Commands" }));
      await settle(element);

      expect(input().value).toBe("cap");
      expect(options()).toHaveLength(2);
    });

    it("does not draw the pill again for an equal copy of what it has, which the chrome hands over on every commit", async () => {
      const commands = given();
      const { element } = await mountPill({ commands });

      element.commands = { ...commands };
      expect(element.isUpdatePending).toBe(false);

      element.commands = { ...commands, keyShortcuts: "Meta+K" };
      expect(element.isUpdatePending).toBe(true);
      await element.updateComplete;
      await element.updateComplete;
      element.commands = { ...commands, onOpen: vi.fn() };
      expect(element.isUpdatePending).toBe(true);
      await element.updateComplete;
      element.commands = { ...commands, fallsBackToBar: true };
      expect(element.isUpdatePending).toBe(true);
    });

    it("is left out of a narrow chrome only when the bar draws one too", async () => {
      await mountPill({ commands: given(true) });
      const shared = screen.getByRole("button", { name: "Commands" });
      expect(shared).toHaveClass(commandsLeftOutWhenNarrow);

      unmountElements();
      await mountPill({ commands: given(false) });
      expect(screen.getByRole("button", { name: "Commands" })).not.toHaveClass(
        commandsLeftOutWhenNarrow,
      );
    });

    it("is drawn again, or removed, as the host changes it", async () => {
      const { element } = await mountPill({ commands: given() });

      element.commands = undefined;
      await element.updateComplete;

      expect(commandsButton()).toBeNull();
    });
  });
});
