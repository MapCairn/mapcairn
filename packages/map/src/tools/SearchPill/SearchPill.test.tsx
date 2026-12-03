// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type SearchResult,
} from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useContext, useMemo } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFocusTargets, type FocusTargets } from "../../chrome";
import { testMapContext } from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { landmarkName } from "../../host/useLandmarkName";
import { privateElements } from "../../lit/privateElements";
import {
  useMessages,
  useSearchProvider,
  useSuggestionProvider,
} from "../../services/hooks";
import { ServicesProvider } from "../../services/ServicesProvider";
import { LiveRegionProvider, useAnnounce } from "../../ui/LiveRegion";
import { SearchPill, type SearchPillProps } from "./SearchPill";
import { elementHost } from "./SearchPill.css";
import { searchPillContent } from "./searchPillContent";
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

let restoreFocus: (name: "search") => void = () => undefined;

interface Setup {
  readonly services?: ReturnType<typeof createFakeServices>;
  readonly label?: string;
  readonly props?: Partial<SearchPillProps>;
  /** Leaves the pill out, as a host does when the tool is off. */
  readonly withoutPill?: boolean;
}

/** Reads what the mount reads and hands the pill its words and services. */
function Harness(props: Partial<SearchPillProps> & { focus: FocusTargets }) {
  const messages = useMessages();
  const name = landmarkName(
    messages,
    "tools.search.label",
    useContext(MapContext)?.label,
  );
  const content = useMemo(
    () => searchPillContent(messages, name),
    [messages, name],
  );
  return (
    <SearchPill
      content={content}
      messages={messages}
      announce={useAnnounce()}
      searchProvider={useSearchProvider()}
      suggestionProvider={useSuggestionProvider()}
      onSelect={() => undefined}
      {...props}
    />
  );
}

function tree(
  { services, label, props, withoutPill = false }: Setup,
  focus: FocusTargets,
) {
  return (
    <ServicesProvider services={services ?? createFakeServices()}>
      <LiveRegionProvider>
        <MapContext.Provider value={testMapContext({ label })}>
          <button type="button" data-testid="outside">
            Outside
          </button>
          {withoutPill ? null : <Harness focus={focus} {...props} />}
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
}

/** Renders the pill and waits for the private element to draw it. */
async function setup(config: Setup = {}) {
  const focusMap = vi.fn();
  const focus = createFocusTargets(focusMap);
  restoreFocus = focus.restore;
  const view = render(tree(config, focus));
  await screen.findByRole("search");
  return {
    ...view,
    focusMap,
    rerenderWith: (next: Setup) => view.rerender(tree(next, focus)),
  };
}

const input = () =>
  screen.getByTestId("location-search-input") as HTMLInputElement;
const options = () => screen.queryAllByTestId("location-search-option");

/** Types the text and presses Enter, then lets the search and the draw finish. */
async function search(text: string) {
  fireEvent.input(input(), { target: { value: text } });
  await act(async () => {
    fireEvent.keyDown(input(), { key: "Enter" });
  });
  await screen.findByTestId("search-pill");
}

describe("SearchPill", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("draws the private element, whose own box has no layout, and a search landmark named Search", async () => {
    await setup();

    const landmark = screen.getByRole("search", { name: "Search" });
    const host = landmark.parentElement;
    expect(host?.localName).toMatch(/^mapcairn-search-\d+$/);
    expect(host?.className).toBe(elementHost);
    expect(landmark).toHaveAttribute("data-chrome", "search-pill");
    expect(screen.getByRole("combobox", { name: "Search places" })).toBe(
      input(),
    );
  });

  it("names the landmark with the map's label, so two maps have two", async () => {
    await setup({ label: "Trail" });

    expect(screen.getByRole("search", { name: "Search (Trail)" })).toBeTruthy();
  });

  it("draws nothing until the private elements have arrived, then draws", async () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const focus = createFocusTargets(vi.fn());
    const { rerender } = render(tree({}, focus));

    expect(screen.queryByRole("search")).toBeNull();

    state.mockRestore();
    rerender(tree({}, focus));
    expect(await screen.findByRole("search")).toBeTruthy();
  });

  it("words the pill again when the catalogue changes", async () => {
    const { rerenderWith } = await setup();
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: { "tools.search.places": "Soek plekke" },
    });

    rerenderWith({ services: createFakeServices({ messages }) });

    expect(await screen.findByRole("combobox", { name: "Soek plekke" })).toBe(
      input(),
    );
  });

  describe("focus", () => {
    it("registers the input, not the element, as the search focus target", async () => {
      const { focusMap } = await setup();

      act(() => restoreFocus("search"));

      expect(document.activeElement).toBe(input());
      expect(focusMap).not.toHaveBeenCalled();
    });

    it("forgets the input when the pill leaves, so focus goes to the map", async () => {
      const { rerenderWith, focusMap } = await setup();

      rerenderWith({ withoutPill: true });
      act(() => restoreFocus("search"));

      expect(focusMap).toHaveBeenCalledTimes(1);
    });

    it("tells the host when the input gains and loses focus, with no arguments", async () => {
      const onFocus = vi.fn();
      const onBlur = vi.fn();
      await setup({ props: { onFocus, onBlur } });

      act(() => input().focus());
      expect(onFocus).toHaveBeenCalledExactlyOnceWith();
      act(() => screen.getByTestId("outside").focus());

      expect(onBlur).toHaveBeenCalledExactlyOnceWith();
    });
  });

  describe("what it hands the element", () => {
    it("searches through the services' provider, tells the host the pick and announces the count", async () => {
      const services = createFakeServices();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const onSelect = vi.fn();
      await setup({ services, props: { onSelect } });

      await search("cap");
      expect(options()).toHaveLength(2);
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "2 results",
      );
      fireEvent.click(options()[1] as HTMLElement);

      expect(onSelect).toHaveBeenCalledExactlyOnceWith(CAPRICORN);
    });

    it("answers a coordinate pair with the catalogue's words, and announces the place", async () => {
      const services = createFakeServices();
      const onSelect = vi.fn();
      await setup({ services, props: { onSelect } });
      act(() => input().focus());

      await search("-26.2041, 28.0473");

      expect(services.fakes.search.searchCalls).toHaveLength(0);
      expect(input().value).toBe("Coordinates 26.20410° S, 28.04730° E");
      expect(screen.getByTestId("live-region-polite").textContent).toBe(
        "Showing Coordinates 26.20410° S, 28.04730° E on the map.",
      );
      expect(onSelect).toHaveBeenCalledOnce();
    });

    it("sends the host's bias, read when the search is submitted", async () => {
      const services = createFakeServices();
      const bias = { south: -34, west: 18, north: -33, east: 19 };
      const getBias = vi.fn(() => bias);
      await setup({ services, props: { getBias } });

      fireEvent.input(input(), { target: { value: "cap" } });
      expect(getBias).not.toHaveBeenCalled();
      await search("cap");

      expect(getBias).toHaveBeenCalledOnce();
      expect(services.fakes.search.searchCalls[0]?.options?.bias).toBe(bias);
    });

    it("tells the host the latest handler, not the first", async () => {
      const services = createFakeServices();
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const first = vi.fn();
      const second = vi.fn();
      const { rerenderWith } = await setup({
        services,
        props: { onSelect: first },
      });
      rerenderWith({ services, props: { onSelect: second } });

      await search("cap");
      fireEvent.click(options()[0] as HTMLElement);

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledExactlyOnceWith(CAPE_TOWN);
    });

    it("searches the new provider when the services change", async () => {
      const first = createFakeServices();
      const second = createFakeServices();
      second.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      const { rerenderWith } = await setup({ services: first });
      rerenderWith({ services: second });

      await search("cap");

      expect(first.fakes.search.searchCalls).toHaveLength(0);
      expect(second.fakes.search.searchCalls).toHaveLength(1);
      expect(options()).toHaveLength(2);
    });

    it("suggests through the services' suggestion provider as the text is typed", async () => {
      const services = createFakeServices();
      services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
      await setup({ services });
      act(() => input().focus());
      vi.useFakeTimers();

      fireEvent.input(input(), { target: { value: "cap" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
      });

      expect(services.fakes.suggestions.suggestCalls).toHaveLength(1);
      expect(options()).toHaveLength(1);
      expect(
        screen
          .getByTestId("location-search-results")
          .getAttribute("aria-label"),
      ).toBe("Suggestions");
    });

    it("suggests nothing, and keeps Enter working, for a host with no suggestion provider", async () => {
      const services = createFakeServices({ suggestions: undefined });
      services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
      await setup({ services });
      act(() => input().focus());
      vi.useFakeTimers();

      fireEvent.input(input(), { target: { value: "cape" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS * 2);
      });
      expect(options()).toHaveLength(0);
      vi.useRealTimers();
      await search("cape");

      expect(options()).toHaveLength(2);
    });
  });

  it("needs no context: it speaks, words and searches with what it is given", async () => {
    const services = createFakeServices();
    services.fakes.search.setDefaultResults([CAPE_TOWN]);
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: { "tools.search.places": "Soek plekke" },
    });
    const announce = vi.fn();
    const onSelect = vi.fn();
    render(
      <SearchPill
        content={searchPillContent(messages, "Soek")}
        messages={messages}
        announce={announce}
        searchProvider={services.search}
        focus={createFocusTargets(vi.fn())}
        onSelect={onSelect}
      />,
    );
    await screen.findByRole("search", { name: "Soek" });

    expect(screen.getByRole("combobox", { name: "Soek plekke" })).toBe(input());
    await search("cape");
    expect(services.fakes.search.searchCalls).toHaveLength(1);
    expect(announce).toHaveBeenCalledOnce();
  });

  it("sets no inline styles", async () => {
    const services = createFakeServices();
    services.fakes.search.failWith("failed");
    const { container } = await setup({ services });

    await search("cape");

    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });
});
