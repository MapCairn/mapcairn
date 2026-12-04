// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type SearchResult,
} from "@mapcairn/core";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../../chrome/focusTargets";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./SearchPill.css";
import { searchPillContent } from "./searchPillContent";
import { searchPillPart } from "./searchPillPart";
import type { SearchPillProps } from "./searchPillProps";
import { SUGGEST_DEBOUNCE_MS } from "./suggestionsSession";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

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

let pill: MountedLeaf<"search", SearchPillProps> | undefined;

/** A pill over the fake services' providers, drawn at once; `update` sets it from new props. */
async function draw(
  services = createFakeServices(),
  props: Partial<SearchPillProps> = {},
) {
  const messages = new FakeMessageCatalogue();
  const announce = vi.fn();
  const all = (next: Partial<SearchPillProps>): SearchPillProps => ({
    content: searchPillContent(messages, "Search"),
    messages,
    announce,
    searchProvider: services.search,
    suggestionProvider: services.suggestions,
    focus: createFocusTargets(vi.fn()),
    onSelect: () => undefined,
    ...next,
  });
  const mounted = mountLeaf(tags, searchPillPart, all(props));
  pill = mounted;
  document.body.append(mounted.element);
  await screen.findByRole("search");
  return {
    element: mounted.element,
    announce,
    update: (next: Partial<SearchPillProps>) =>
      mounted.update(all({ ...props, ...next })),
  };
}

afterEach(() => {
  pill?.destroy();
  pill = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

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

describe("the search pill as a part", () => {
  it("is drawn in a host that makes no box, as a search landmark with the name it was given", async () => {
    const { element } = await draw();

    expect(element.className).toBe(elementHost);
    expect(screen.getByRole("search", { name: "Search" })).toBeInTheDocument();
  });

  it("searches through the provider it is given, tells the host the pick and announces the count", async () => {
    const services = createFakeServices();
    services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    const onSelect = vi.fn();
    const { announce } = await draw(services, { onSelect });

    await search("cap");
    expect(options()).toHaveLength(2);
    expect(announce).toHaveBeenCalledOnce();
    fireEvent.click(options()[1] as HTMLElement);

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(CAPRICORN);
  });

  it("sends the host's bias, read when the search is submitted", async () => {
    const services = createFakeServices();
    const bias = { south: -34, west: 18, north: -33, east: 19 };
    const getBias = vi.fn(() => bias);
    await draw(services, { getBias });

    fireEvent.input(input(), { target: { value: "cap" } });
    expect(getBias).not.toHaveBeenCalled();
    await search("cap");

    expect(getBias).toHaveBeenCalledOnce();
    expect(services.fakes.search.searchCalls[0]?.options?.bias).toBe(bias);
  });

  it("tells the host the latest handler, not the first, and searches a new provider", async () => {
    const first = createFakeServices();
    const second = createFakeServices();
    second.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    const onFirst = vi.fn();
    const onSecond = vi.fn();
    const { update } = await draw(first, { onSelect: onFirst });
    update({ onSelect: onSecond, searchProvider: second.search });

    await search("cap");
    fireEvent.click(options()[0] as HTMLElement);

    expect(first.fakes.search.searchCalls).toHaveLength(0);
    expect(second.fakes.search.searchCalls).toHaveLength(1);
    expect(onFirst).not.toHaveBeenCalled();
    expect(onSecond).toHaveBeenCalledExactlyOnceWith(CAPE_TOWN);
  });

  it("tells the host when the input gains and loses focus, with no arguments", async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const outside = document.createElement("button");
    document.body.append(outside);
    await draw(createFakeServices(), { onFocus, onBlur });

    act(() => input().focus());
    expect(onFocus).toHaveBeenCalledExactlyOnceWith();
    act(() => outside.focus());

    expect(onBlur).toHaveBeenCalledExactlyOnceWith();
    outside.remove();
  });

  it("suggests through the suggestion provider as the text is typed", async () => {
    const services = createFakeServices();
    services.fakes.suggestions.setDefaultResults([CAPE_TOWN]);
    await draw(services);
    act(() => input().focus());
    vi.useFakeTimers();

    fireEvent.input(input(), { target: { value: "cap" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUGGEST_DEBOUNCE_MS);
    });

    expect(services.fakes.suggestions.suggestCalls).toHaveLength(1);
    expect(options()).toHaveLength(1);
  });

  it("suggests nothing, and keeps Enter working, without a suggestion provider", async () => {
    const services = createFakeServices({ suggestions: undefined });
    services.fakes.search.setDefaultResults([CAPE_TOWN, CAPRICORN]);
    await draw(services);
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
