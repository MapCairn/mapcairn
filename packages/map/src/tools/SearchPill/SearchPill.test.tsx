// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type SearchResult,
} from "@mapcairn/core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FocusRegistryProvider, useFocusReturn } from "../../chrome";
import { ServicesProvider } from "../../services/ServicesProvider";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { SearchPill, type SearchPillProps } from "./SearchPill";
import { SUGGEST_DEBOUNCE_MS } from "./suggestionsSession";

const CAPE_TOWN: SearchResult = {
  id: "ct",
  label: "Cape Town",
  secondaryLabel: "Western Cape, South Africa",
  centre: { lat: -33.9249, lng: 18.4241 },
};
const CAPRICORN: SearchResult = {
  id: "cp",
  label: "Capricorn",
  centre: { lat: -23.9, lng: 29.4 },
};
const CAPE_AGULHAS: SearchResult = {
  id: "ca",
  label: "Cape Agulhas",
  secondaryLabel: "Western Cape",
  centre: { lat: -34.83, lng: 20.0 },
};

let restoreFocus: (name: "search") => void = () => undefined;

function RestoreProbe() {
  restoreFocus = useFocusReturn();
  return null;
}

function setup(
  props: Partial<SearchPillProps> = {},
  services = createFakeServices(),
) {
  const onSelect = vi.fn();
  const focusMap = vi.fn();
  const view = render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <FocusRegistryProvider focusMap={focusMap}>
          <RestoreProbe />
          <button type="button" data-testid="outside">
            Outside
          </button>
          <SearchPill onSelect={onSelect} {...props} />
        </FocusRegistryProvider>
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  return { ...view, services, onSelect, focusMap };
}

const input = () => screen.getByTestId("location-search-input");
const listbox = () => screen.getByTestId("location-search-results");
const options = () => within(listbox()).queryAllByRole("option");

const searchButton = () => screen.getByRole("button", { name: "Search" });

/** Returns false when the key's default action was prevented. */
function press(key: string, init: KeyboardEventInit = {}): boolean {
  return fireEvent.keyDown(input(), { key, ...init });
}

/** Types the text and presses Enter, then lets the search settle. */
async function search(text: string) {
  fireEvent.change(input(), { target: { value: text } });
  await act(async () => {
    press("Enter");
  });
}

describe("SearchPill", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("structure", () => {
    it("is a named search landmark holding a named combobox", () => {
      setup();
      const landmark = screen.getByRole("search", { name: "Search" });
      const combobox = within(landmark).getByRole("combobox", {
        name: "Search places",
      });
      expect(combobox).toBe(input());
      expect(combobox.getAttribute("placeholder")).toBe("Search places");
      expect(combobox.getAttribute("aria-autocomplete")).toBe("list");
      expect(combobox.getAttribute("aria-expanded")).toBe("false");
      expect(combobox.getAttribute("aria-activedescendant")).toBeNull();
    });

    it("points aria-controls at the listbox even while it is empty", () => {
      setup();
      const id = input().getAttribute("aria-controls");
      expect(id).toBeTruthy();
      expect(listbox().id).toBe(id);
      expect(listbox().getAttribute("role")).toBe("listbox");
    });

    it("marks the chrome and the panel", () => {
      setup();
      expect(screen.getByTestId("search-pill").dataset.chrome).toBeTruthy();
      expect(
        screen.getByTestId("location-search-panel").dataset.chrome,
      ).toBeTruthy();
    });

    it("adds no live regions of its own", async () => {
      const { services } = setup();
      services.fakes.search.failWith("failed");
      await search("cape");
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(screen.getAllByRole("alert")).toHaveLength(1);
    });

    it("sets no inline styles", async () => {
      const { container, services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      await search("cape");
      expect(container.querySelectorAll("[style]")).toHaveLength(0);
    });

    it("registers the input as the search focus target", () => {
      const { focusMap } = setup();
      act(() => restoreFocus("search"));
      expect(document.activeElement).toBe(input());
      expect(focusMap).not.toHaveBeenCalled();
    });
  });

  describe("showing results", () => {
    it("lists labels and secondary labels as options and expands the combobox", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await search("cap");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      const found = options();
      expect(found).toHaveLength(2);
      expect(found[0]?.textContent).toContain("Cape Town");
      expect(found[0]?.textContent).toContain("Western Cape, South Africa");
      expect(found[1]?.textContent).toBe("Capricorn");
      expect(
        found.every((o) => o.getAttribute("aria-selected") === "false"),
      ).toBe(true);
      expect(screen.getByTestId("location-search-panel").hidden).toBe(false);
    });

    it("never takes focus from the input", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cap");
      press("ArrowDown");
      press("ArrowDown");
      expect(document.activeElement).toBe(input());
      expect(listbox().contains(document.activeElement)).toBe(false);
    });

    it("hides the panel when there is nothing to show", () => {
      setup();
      expect(screen.getByTestId("location-search-panel").hidden).toBe(true);
    });

    it("renders only the latest results when typing continues", async () => {
      const { services } = setup();
      const first = services.fakes.search.holdNext();
      const second = services.fakes.search.holdNext();
      await search("ca");
      await search("cap");
      await act(async () => second.resolve([CAPRICORN, CAPE_AGULHAS]));
      await act(async () => first.resolve([CAPE_TOWN, CAPRICORN]));
      expect(options().map((o) => o.textContent)).toEqual([
        "Capricorn",
        "Cape AgulhasWestern Cape",
      ]);
    });

    it("announces the number of results", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await search("cap");
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "2 results",
      );
    });

    it("passes the bias, read when the search is submitted, to the provider", async () => {
      const bias = { south: -34, west: 18, north: -33, east: 19 };
      const getBias = vi.fn(() => bias);
      const { services } = setup({ getBias });
      fireEvent.change(input(), { target: { value: "cap" } });
      expect(getBias).not.toHaveBeenCalled();
      await act(async () => {
        press("Enter");
      });
      expect(getBias).toHaveBeenCalledTimes(1);
      expect(services.fakes.search.searchCalls[0]?.options?.bias).toBe(bias);
    });
  });

  describe("submitting", () => {
    it("sends nothing while the user types, and keeps the panel closed", async () => {
      const { services } = setup();
      input().focus();
      fireEvent.change(input(), { target: { value: "ca" } });
      fireEvent.change(input(), { target: { value: "cape" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("Enter with no active option searches for the text and opens the list", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      fireEvent.change(input(), { target: { value: "cape" } });
      let notPrevented = true;
      await act(async () => {
        notPrevented = press("Enter");
      });
      expect(notPrevented).toBe(false);
      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cape",
      ]);
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(options()).toHaveLength(2);
    });

    it("has a named Search button after the input that searches and keeps focus in the input", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      fireEvent.change(input(), { target: { value: "cape" } });
      const button = searchButton();
      expect(
        input().compareDocumentPosition(button) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(fireEvent.mouseDown(button)).toBe(false);
      await act(async () => {
        fireEvent.click(button);
      });
      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(document.activeElement).toBe(input());
    });

    it("marks the Search button unavailable until there is enough text", () => {
      setup();
      expect(searchButton().getAttribute("aria-disabled")).toBe("true");
      fireEvent.change(input(), { target: { value: "c" } });
      expect(searchButton().getAttribute("aria-disabled")).toBe("true");
      fireEvent.change(input(), { target: { value: "ca" } });
      expect(searchButton().getAttribute("aria-disabled")).not.toBe("true");
    });

    it("hides the old results as soon as the text changes", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      await search("cape");
      fireEvent.change(input(), { target: { value: "capr" } });
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });
  });

  describe("text states", () => {
    it("says Searching... while waiting", async () => {
      const { services } = setup();
      services.fakes.search.holdNext();
      await search("cape");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(screen.getByText("Searching...")).toBeTruthy();
      expect(options()).toHaveLength(0);
    });

    it("says when nothing matched", async () => {
      setup();
      await search("zzzz");
      expect(screen.getByText("Nothing matched that search.")).toBeTruthy();
      expect(screen.queryByText("Searching...")).toBeNull();
    });

    it.each(["offline", "rate-limited", "failed"] as const)(
      "shows one friendly message with Retry for a %s failure",
      async (kind) => {
        const { services } = setup();
        services.fakes.search.failWith(kind);
        await search("cape");
        expect(
          screen.getByText(
            "Search is unavailable right now. Please try again.",
          ),
        ).toBeTruthy();
        expect(screen.getByTestId("location-search-retry").textContent).toBe(
          "Retry",
        );
      },
    );

    it("retries when Retry is pressed and keeps focus in the input", async () => {
      const { services } = setup();
      services.fakes.search.failWith("failed");
      input().focus();
      await search("cape");
      services.fakes.search.clearFailure();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const retry = screen.getByTestId("location-search-retry");
      expect(fireEvent.mouseDown(retry)).toBe(false);
      await act(async () => {
        fireEvent.click(retry);
      });
      expect(options().map((o) => o.textContent)).toEqual([
        "Cape TownWestern Cape, South Africa",
        "Capricorn",
      ]);
      expect(document.activeElement).toBe(input());
    });

    it("lets a keyboard user Tab to Retry without closing the panel", async () => {
      const { services } = setup();
      services.fakes.search.failWith("failed");
      input().focus();
      await search("cape");
      const retry = screen.getByTestId("location-search-retry");
      act(() => retry.focus());
      expect(screen.getByTestId("location-search-retry")).toBe(retry);
      expect(input().getAttribute("aria-expanded")).toBe("true");
    });
  });

  describe("right to left", () => {
    it("isolates each place name, so a name in another script keeps its order", async () => {
      const view = setup();
      view.services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cap");
      const [option] = options();
      const names = option?.querySelectorAll("bdi") ?? [];
      expect([...names].map((name) => name.textContent)).toEqual([
        "Cape Town",
        "Western Cape, South Africa",
      ]);
    });
  });

  describe("keyboard", () => {
    async function withResults() {
      const view = setup();
      view.services.fakes.search.setDefaultResults([
        CAPE_TOWN,
        CAPRICORN,
        CAPE_AGULHAS,
      ]);
      input().focus();
      await search("cap");
      return view;
    }

    const activeId = () => input().getAttribute("aria-activedescendant");

    it("ArrowDown moves the active option and wraps", async () => {
      await withResults();
      expect(press("ArrowDown")).toBe(false);
      expect(activeId()).toBe(options()[0]?.id);
      expect(options()[0]?.getAttribute("aria-selected")).toBe("true");
      press("ArrowDown");
      expect(activeId()).toBe(options()[1]?.id);
      expect(options()[0]?.getAttribute("aria-selected")).toBe("false");
      press("ArrowDown");
      press("ArrowDown");
      expect(activeId()).toBe(options()[0]?.id);
    });

    it("ArrowUp starts at the last option and wraps", async () => {
      await withResults();
      expect(press("ArrowUp")).toBe(false);
      expect(activeId()).toBe(options()[2]?.id);
      press("ArrowUp");
      expect(activeId()).toBe(options()[1]?.id);
      press("ArrowUp");
      press("ArrowUp");
      expect(activeId()).toBe(options()[2]?.id);
    });

    it("marks the active option with a chevron as well as selection", async () => {
      await withResults();
      expect(options()[0]?.querySelector("svg")).toBeNull();
      press("ArrowDown");
      expect(options()[0]?.querySelector("svg")).not.toBeNull();
      expect(options()[1]?.querySelector("svg")).toBeNull();
    });

    it("ArrowDown reopens a list closed with Escape and activates the first option", async () => {
      await withResults();
      press("Escape");
      expect(input().getAttribute("aria-expanded")).toBe("false");
      press("ArrowDown");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(activeId()).toBe(options()[0]?.id);
    });

    it("ArrowUp reopens a closed list on the last option", async () => {
      await withResults();
      press("Escape");
      press("ArrowUp");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(activeId()).toBe(options()[2]?.id);
    });

    it("ArrowDown opens the text panel when the search found nothing, without an active option", async () => {
      setup();
      await search("zzzz");
      press("Escape");
      expect(press("ArrowDown")).toBe(false);
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(activeId()).toBeNull();
    });

    it("leaves the arrow keys alone when there is no search", () => {
      setup();
      expect(press("ArrowDown")).toBe(true);
      expect(press("ArrowUp")).toBe(true);
    });

    it.each(["Home", "End"])(
      "%s is left to the browser to move the caret, and returns visual focus to the input",
      async (key) => {
        await withResults();
        press("ArrowDown");
        expect(activeId()).not.toBeNull();
        expect(press(key)).toBe(true);
        expect(activeId()).toBeNull();
        expect(input().getAttribute("aria-expanded")).toBe("true");
        expect(
          options().every((o) => o.getAttribute("aria-selected") === "false"),
        ).toBe(true);
      },
    );

    it("Enter selects the active option and fills the input with its label", async () => {
      const { onSelect } = await withResults();
      press("ArrowDown");
      press("ArrowDown");
      expect(press("Enter")).toBe(false);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect((input() as HTMLInputElement).value).toBe("Capricorn");
      expect(input().getAttribute("aria-expanded")).toBe("false");
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
      expect(document.activeElement).toBe(input());
    });

    it("does not search again for the label that was just selected", async () => {
      const { services } = await withResults();
      const before = services.fakes.search.searchCalls.length;
      press("ArrowDown");
      press("Enter");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(services.fakes.search.searchCalls).toHaveLength(before);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("searches again when the user edits the text after selecting", async () => {
      const { services } = await withResults();
      press("ArrowDown");
      press("Enter");
      const before = services.fakes.search.searchCalls.length;
      await search("Cape Towns");
      expect(services.fakes.search.searchCalls).toHaveLength(before + 1);
    });

    it("Enter with no active option selects nothing and does not search the same text again", async () => {
      const { onSelect, services } = await withResults();
      await act(async () => {
        press("Enter");
      });
      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(input().getAttribute("aria-expanded")).toBe("true");
    });

    it("Enter reopens a list closed with Escape, without selecting or searching", async () => {
      const { onSelect, services } = await withResults();
      press("ArrowDown");
      press("Escape");
      expect(input().getAttribute("aria-expanded")).toBe("false");
      await act(async () => {
        press("Enter");
      });
      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls).toHaveLength(1);
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
    });

    it("ignores keys pressed during IME composition", async () => {
      const { onSelect } = await withResults();
      press("ArrowDown");
      expect(press("Enter", { isComposing: true })).toBe(true);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("Escape closes the list, a second Escape clears the text, and a third reaches the page", async () => {
      await withResults();
      const reachedPage = vi.fn();
      document.addEventListener("keydown", reachedPage);
      try {
        press("ArrowDown");
        reachedPage.mockClear();
        expect(press("Escape")).toBe(false);
        expect(input().getAttribute("aria-expanded")).toBe("false");
        expect(input().getAttribute("aria-activedescendant")).toBeNull();
        expect((input() as HTMLInputElement).value).toBe("cap");

        expect(press("Escape")).toBe(false);
        expect((input() as HTMLInputElement).value).toBe("");
        expect(reachedPage).not.toHaveBeenCalled();

        expect(press("Escape")).toBe(true);
        expect(reachedPage).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener("keydown", reachedPage);
      }
    });

    it("typing resets the active option", async () => {
      await withResults();
      press("ArrowDown");
      fireEvent.change(input(), { target: { value: "capr" } });
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
    });

    it("drops the active option when new results replace the list", async () => {
      const { services } = await withResults();
      press("ArrowDown");
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      await search("capr");
      expect(options()).toHaveLength(2);
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
    });

    it("ignores other keys", async () => {
      await withResults();
      expect(press("a")).toBe(true);
      expect(press("Tab")).toBe(true);
    });
  });

  describe("pointer", () => {
    it("selects an option on click without moving focus", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cap");
      const option = options()[1] as HTMLElement;
      expect(fireEvent.mouseDown(option)).toBe(false);
      fireEvent.click(option);
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect((input() as HTMLInputElement).value).toBe("Capricorn");
      expect(document.activeElement).toBe(input());
    });
  });

  describe("clear button", () => {
    it("appears only when there is text", () => {
      setup();
      expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
      fireEvent.change(input(), { target: { value: "c" } });
      expect(screen.getByRole("button", { name: "Clear search" })).toBeTruthy();
    });

    it("empties the box, closes the list and returns focus to the input", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      await search("cape");
      const clear = screen.getByRole("button", { name: "Clear search" });
      expect(fireEvent.mouseDown(clear)).toBe(false);
      fireEvent.click(clear);
      expect((input() as HTMLInputElement).value).toBe("");
      expect(input().getAttribute("aria-expanded")).toBe("false");
      expect(options()).toHaveLength(0);
      expect(document.activeElement).toBe(input());
      expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    });
  });

  describe("focus", () => {
    it("passes focus and blur through", () => {
      const onFocus = vi.fn();
      const onBlur = vi.fn();
      setup({ onFocus, onBlur });
      act(() => input().focus());
      expect(onFocus).toHaveBeenCalledTimes(1);
      act(() => screen.getByTestId("outside").focus());
      expect(onBlur).toHaveBeenCalledTimes(1);
    });

    it("closes the list when focus leaves the search", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cape");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      act(() => screen.getByTestId("outside").focus());
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("keeps the list open when focus moves to the clear button", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cape");
      act(() => screen.getByRole("button", { name: "Clear search" }).focus());
      expect(input().getAttribute("aria-expanded")).toBe("true");
    });

    it("shows the results again when the input regains focus", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cape");
      act(() => screen.getByTestId("outside").focus());
      act(() => input().focus());
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(options()).toHaveLength(2);
    });
  });

  describe("coordinates", () => {
    const JOHANNESBURG = {
      id: "coordinates:-26.20410,28.04730",
      label: "Coordinates 26.20410° S, 28.04730° E",
      centre: { lat: -26.2041, lng: 28.0473 },
    };

    it("goes straight to a coordinate pair, which is one result, without asking the geocoder", async () => {
      const { services, onSelect } = setup();
      input().focus();
      await search("-26.2041, 28.0473");
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(JOHANNESBURG);
      expect(options()).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("fills the box with the place's name, as picking from a list does", async () => {
      setup();
      input().focus();
      await search("26.2041S 28.0473E");
      expect((input() as HTMLInputElement).value).toBe(JOHANNESBURG.label);
    });

    it("names the place it went to, once, instead of counting results", async () => {
      setup();
      input().focus();
      await search("-26.2041, 28.0473");
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "Showing Coordinates 26.20410° S, 28.04730° E on the map.",
      );
    });

    it("keeps focus in the box", async () => {
      setup();
      input().focus();
      await search("-26.2041 28.0473");
      expect(document.activeElement).toBe(input());
    });

    it("does not say anything about searching or a missing match", async () => {
      setup();
      input().focus();
      await search("-26.2041, 28.0473");
      const panel = screen.getByTestId("location-search-panel");
      expect(panel.textContent).not.toContain("Searching");
      expect(panel.textContent).not.toContain("Nothing matched");
    });
  });

  describe("a search that finds one place", () => {
    it("goes to it on Enter: the host is told, the box shows its name and no list opens", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      await search("cape");
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect((input() as HTMLInputElement).value).toBe("Cape Town");
      expect(options()).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
      expect(document.activeElement).toBe(input());
    });

    it("says where the map went, and not how many results there were", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      await search("cape");
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "Showing Cape Town on the map.",
      );
    });

    it("goes to it from the Search button too, keeping focus in the box", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      fireEvent.change(input(), { target: { value: "cape" } });
      await act(async () => {
        fireEvent.click(searchButton());
      });
      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(document.activeElement).toBe(input());
    });

    it("does not suggest anything more for the name it filled in", async () => {
      const { services } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      services.fakes.suggestions.setDefaultResults([CAPRICORN]);
      input().focus();
      await search("cape");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);
      });
      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
      expect(options()).toHaveLength(0);
    });

    it("searches again when the name is edited, and goes to the new only result", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      await search("cape");
      services.fakes.search.setDefaultResults([CAPRICORN]);
      input().focus();
      await search("capricorn");
      expect(onSelect).toHaveBeenCalledTimes(2);
      expect(onSelect).toHaveBeenLastCalledWith(CAPRICORN);
    });

    it("shows the list instead when focus has moved on before the answer arrives", async () => {
      const { services, onSelect } = setup();
      const held = services.fakes.search.holdNext();
      input().focus();
      await search("cape");
      act(() => screen.getByTestId("outside").focus());
      await act(async () => held.resolve([CAPE_TOWN]));
      expect(onSelect).not.toHaveBeenCalled();
      expect((input() as HTMLInputElement).value).toBe("cape");
      // The answer is kept as a list, which shows when the person comes back.
      act(() => input().focus());
      expect(options().map((o) => o.textContent)).toEqual([
        "Cape TownWestern Cape, South Africa",
      ]);
    });

    it("goes only to the answer to the newest search when two single answers arrive out of order", async () => {
      const { services, onSelect } = setup();
      const first = services.fakes.search.holdNext();
      const second = services.fakes.search.holdNext();
      input().focus();
      await search("ca");
      await search("cap");
      await act(async () => second.resolve([CAPRICORN]));
      await act(async () => first.resolve([CAPE_TOWN]));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect((input() as HTMLInputElement).value).toBe("Capricorn");
    });

    it("searches again when Enter is pressed on the label it filled in, and goes there again", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN]);
      input().focus();
      await search("cape");
      await act(async () => {
        press("Enter");
      });
      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cape",
        "Cape Town",
      ]);
      expect(onSelect).toHaveBeenCalledTimes(2);
    });

    it("opens the list for several results and goes nowhere until one is chosen", async () => {
      const { services, onSelect } = setup();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      input().focus();
      await search("cap");
      expect(onSelect).not.toHaveBeenCalled();
      expect(options()).toHaveLength(2);
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "2 results",
      );
    });

    it("says nothing matched when there is none, and goes nowhere", async () => {
      const { onSelect } = setup();
      input().focus();
      await search("zzzz");
      expect(onSelect).not.toHaveBeenCalled();
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "No results",
      );
    });
  });

  describe("suggestions", () => {
    /** Types the text and lets the debounce and the request finish. */
    async function type(text: string) {
      fireEvent.change(input(), { target: { value: text } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
      });
    }

    function withSuggestions(...results: SearchResult[]) {
      const view = setup();
      view.services.fakes.suggestions.setDefaultResults(results);
      return view;
    }

    it("lists suggestions as options in a listbox named Suggestions, as the text is typed", async () => {
      withSuggestions(CAPE_TOWN, CAPRICORN);
      await type("cap");
      expect(options().map((option) => option.textContent)).toEqual([
        "Cape TownWestern Cape, South Africa",
        "Capricorn",
      ]);
      expect(listbox().getAttribute("aria-label")).toBe("Suggestions");
      expect(input().getAttribute("aria-expanded")).toBe("true");
      expect(input().getAttribute("aria-activedescendant")).toBeNull();
    });

    it("names the listbox for results again after a submitted search", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      await type("cap");
      await act(async () => {
        press("Enter");
      });
      expect(listbox().getAttribute("aria-label")).toBe("Search results");
      expect(options().map((option) => option.textContent)).toEqual([
        "Capricorn",
        "Cape AgulhasWestern Cape",
      ]);
    });

    it("keeps the listbox closed when there are no suggestions", async () => {
      setup();
      await type("zzz");
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("moves through the suggestions with the arrow keys and selects one with Enter", async () => {
      const { onSelect, services } = withSuggestions(CAPE_TOWN, CAPRICORN);
      await type("cap");
      press("ArrowDown");
      press("ArrowDown");
      expect(input().getAttribute("aria-activedescendant")).toBe(
        options()[1]?.id,
      );
      press("Enter");
      expect(onSelect).toHaveBeenCalledWith(CAPRICORN);
      expect((input() as HTMLInputElement).value).toBe("Capricorn");
      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("selects a suggestion by tap without moving focus", async () => {
      const { onSelect } = withSuggestions(CAPE_TOWN);
      input().focus();
      await type("cap");
      fireEvent.click(options()[0] as HTMLElement);
      expect(onSelect).toHaveBeenCalledWith(CAPE_TOWN);
      expect(document.activeElement).toBe(input());
    });

    it("does not suggest again for the label that picking filled in", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      await type("cap");
      fireEvent.click(options()[0] as HTMLElement);
      const calls = services.fakes.suggestions.suggestCalls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 3);
      });
      expect(services.fakes.suggestions.suggestCalls).toHaveLength(calls);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("asks nothing when the input loses focus before the text settles", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      fireEvent.focus(input());
      fireEvent.change(input(), { target: { value: "cap" } });
      fireEvent.blur(input(), { relatedTarget: document.body });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);
      });
      expect(services.fakes.suggestions.suggestCalls).toHaveLength(0);
    });

    it("keeps the geocoder's results when Enter is pressed while a suggestion request is still pending", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      const held = services.fakes.suggestions.holdNext();
      await type("cap");
      await act(async () => {
        press("Enter");
      });
      await act(async () => {
        held.resolve([CAPE_TOWN]);
      });
      expect(listbox().getAttribute("aria-label")).toBe("Search results");
      expect(options().map((option) => option.textContent)).toEqual([
        "Capricorn",
        "Cape AgulhasWestern Cape",
      ]);
    });

    it("suggests again when the picked label is edited", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      await type("cap");
      fireEvent.click(options()[0] as HTMLElement);
      await type("Cape Tow");
      expect(services.fakes.suggestions.suggestCalls.at(-1)?.query).toBe(
        "Cape Tow",
      );
      expect(options()).toHaveLength(1);
    });

    it("submits the text to the geocoder when Enter is pressed with no suggestion active", async () => {
      const { services, onSelect } = withSuggestions(CAPE_TOWN);
      services.fakes.search.setDefaultResults([CAPRICORN, CAPE_AGULHAS]);
      await type("cap");
      await act(async () => {
        press("Enter");
      });
      expect(onSelect).not.toHaveBeenCalled();
      expect(services.fakes.search.searchCalls.map((c) => c.query)).toEqual([
        "cap",
      ]);
    });

    it("submits the text with the Search button too", async () => {
      const { services } = withSuggestions(CAPE_TOWN);
      await type("cap");
      await act(async () => {
        fireEvent.click(searchButton());
      });
      expect(services.fakes.search.searchCalls).toHaveLength(1);
    });

    it("closes the list with Escape and opens it again with the next character", async () => {
      withSuggestions(CAPE_TOWN);
      await type("cap");
      press("Escape");
      expect(input().getAttribute("aria-expanded")).toBe("false");
      expect((input() as HTMLInputElement).value).toBe("cap");
      await type("cape");
      expect(input().getAttribute("aria-expanded")).toBe("true");
    });

    it("opens a closed list of suggestions with ArrowDown", async () => {
      withSuggestions(CAPE_TOWN);
      await type("cap");
      press("Escape");
      expect(press("ArrowDown")).toBe(false);
      expect(input().getAttribute("aria-expanded")).toBe("true");
    });

    it("leaves ArrowDown alone when there is nothing to show", () => {
      setup();
      fireEvent.change(input(), { target: { value: "ca" } });
      expect(press("ArrowDown")).toBe(true);
    });

    it("hides the suggestions when the text is cut below the minimum", async () => {
      withSuggestions(CAPE_TOWN);
      await type("cap");
      fireEvent.change(input(), { target: { value: "ca" } });
      expect(options()).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
    });

    it("clears the suggestions with the Clear button", async () => {
      withSuggestions(CAPE_TOWN);
      await type("cap");
      fireEvent.click(screen.getByTestId("location-search-clear"));
      expect(options()).toHaveLength(0);
      expect((input() as HTMLInputElement).value).toBe("");
    });

    it("works as before when the host supplies no suggestion provider", async () => {
      const services = createFakeServices({ suggestions: undefined });
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      render(
        <ServicesProvider services={services}>
          <LiveRegionProvider>
            <FocusRegistryProvider focusMap={vi.fn()}>
              <SearchPill onSelect={vi.fn()} />
            </FocusRegistryProvider>
          </LiveRegionProvider>
        </ServicesProvider>,
      );
      await type("cape");
      expect(options()).toHaveLength(0);
      expect(input().getAttribute("aria-expanded")).toBe("false");
      await act(async () => {
        press("Enter");
      });
      expect(options()).toHaveLength(2);
    });

    it("shows nothing and keeps Enter working when the provider fails", async () => {
      const { services } = setup();
      services.fakes.suggestions.failWith("failed");
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await type("cape");
      expect(options()).toHaveLength(0);
      await act(async () => {
        press("Enter");
      });
      expect(options()).toHaveLength(2);
    });
  });

  describe("copy", () => {
    it("asks the catalogue by key for its labels and states", async () => {
      const messages = new FakeMessageCatalogue({
        language: "af",
        overrides: {
          "tools.search.places": "Soek plekke",
          "tools.search.nothingMatched": "Niks het gepas nie.",
        },
      });
      setup({}, createFakeServices({ messages }));
      expect(input()).toHaveAttribute("placeholder", "Soek plekke");
      expect(input()).toHaveAccessibleName("Soek plekke");
      await search("zzzz");
      expect(screen.getByText("Niks het gepas nie.")).toBeTruthy();
      expect(messages.calls.map((call) => call.key)).toEqual(
        expect.arrayContaining([
          "tools.search.label",
          "tools.search.places",
          "tools.search.suggestions",
          "tools.search.nothingMatched",
        ]),
      );
    });
  });
});
