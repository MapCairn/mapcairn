// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  createFakeServices,
  FakeMessageCatalog,
  formatMessage,
  type LatLng,
  type SearchResult,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { button as buttonRecipe } from "../../ui/Button/Button.css";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import * as styles from "./Directions.css";
import type { PlaceSearchElement } from "./PlaceSearchElement";
import { placeSearchContent } from "./placeSearchContent";

const tags = definePrivateElements();

const NAIROBI: SearchResult = {
  id: "nairobi",
  label: "Nairobi",
  secondaryLabel: "Kenya",
  center: { lat: -1.2921, lng: 36.8219 },
};
const MOMBASA: SearchResult = {
  id: "mombasa",
  label: "Mombasa",
  center: { lat: -4.0435, lng: 39.6682 },
};

type Services = ReturnType<typeof createFakeServices>;

interface Mounted {
  readonly element: PlaceSearchElement;
  readonly services: Services;
  readonly addStop: ReturnType<
    typeof vi.fn<(center: LatLng, label: string) => void>
  >;
  /** What the element has announced, as text, in order. */
  readonly spoken: string[];
}

interface MountOptions {
  readonly services?: Services;
  readonly full?: boolean;
  readonly getBias?: () => Bounds | undefined;
  readonly level?: 3 | 4;
}

/** The element as its React part makes it: every property handed over, then drawn. */
async function mountSearch({
  services = createFakeServices(),
  full = false,
  getBias,
  level = 3,
}: MountOptions = {}): Promise<Mounted> {
  const spoken: string[] = [];
  const addStop = vi.fn<(center: LatLng, label: string) => void>();
  const element = document.createElement(
    tags.placeSearch,
  ) as PlaceSearchElement;
  element.headingId = "place-search-heading";
  element.headingLevel = level;
  element.content = placeSearchContent(services.messages);
  element.full = full;
  element.searchProvider = services.search;
  element.messages = services.messages;
  element.announce = (said) => {
    spoken.push(
      typeof said === "string" ? said : formatMessage(services.messages, said),
    );
  };
  element.getBias = getBias;
  element.addStop = addStop;
  await mountElement(element);
  return { element, services, addStop, spoken };
}

/** Lets promises and the element's own draw finish. */
async function settle(element: PlaceSearchElement): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await element.updateComplete;
}

const input = () =>
  screen.getByTestId("directions-search-input") as HTMLInputElement;
const submitButton = () => screen.getByTestId("directions-search-submit");
const form = () => screen.getByRole("form", { name: "Search for a stop" });
const results = () => screen.queryAllByTestId("directions-search-result");

async function type(element: PlaceSearchElement, text: string) {
  fireEvent.input(input(), { target: { value: text } });
  await settle(element);
}

async function submit(element: PlaceSearchElement) {
  fireEvent.submit(form());
  await settle(element);
}

async function search(element: PlaceSearchElement, text: string) {
  await type(element, text);
  await submit(element);
}

describe("the private place search element", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    unmountElements();
    vi.useRealTimers();
  });

  it("is a group named by its heading, with a named form, drawn in the light DOM", async () => {
    const { element } = await mountSearch();

    const group = screen.getByRole("region", { name: "Find a stop" });
    expect(group.localName).toBe("section");
    expect(group.className).toBe(styles.group);
    expect(group.parentElement).toBe(element);
    expect(form().className).toBe(styles.group);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("draws a heading at the level it is given that can take script focus but is not a tab stop", async () => {
    const { element } = await mountSearch({ level: 4 });

    const heading = screen.getByRole("heading", { level: 4 });
    expect(heading.id).toBe("place-search-heading");
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(heading.className).toBe(visuallyHidden);
    expect(element.heading).toBe(heading);

    element.headingLevel = 3;
    await element.updateComplete;
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 4 })).toBeNull();
  });

  it("draws a plain text box that is not a combobox, with the attributes of a place field", async () => {
    await mountSearch();

    const box = input();
    expect(box.className).toBe(styles.searchInput);
    expect(box.type).toBe("text");
    expect(box.getAttribute("aria-label")).toBe(
      "Search places to add as a stop",
    );
    // The name starts with the visible words, so voice control can say them.
    expect(box.getAttribute("aria-label")?.startsWith(box.placeholder)).toBe(
      true,
    );
    expect(box.placeholder).toBe("Search places");
    expect(box.getAttribute("autocomplete")).toBe("off");
    expect(box.getAttribute("autocapitalize")).toBe("off");
    expect(box.getAttribute("spellcheck")).toBe("false");
    expect(box.getAttribute("enterkeyhint")).toBe("search");
    expect(box.hasAttribute("role")).toBe(false);
    expect(box.value).toBe("");
  });

  it("names the group for a screen reader but shows no heading over the box, which says what to do", async () => {
    await mountSearch();

    const heading = screen.getByRole("heading", {
      name: "Find a stop",
    });
    expect(heading.className).toBe(visuallyHidden);
  });

  it("puts the Search button beside the box as an icon with its name, in one row", async () => {
    await mountSearch();

    const row = input().parentElement;
    expect(row?.className).toBe(styles.searchRow);
    expect(submitButton().parentElement).toBe(row);
    expect(submitButton().getAttribute("aria-label")).toBe("Search");
    expect(submitButton().textContent?.trim()).toBe("");
  });

  it("sends nothing while the text is typed", async () => {
    const { element, services } = await mountSearch();

    await type(element, "Nairobi");

    expect(input().value).toBe("Nairobi");
    expect(services.fakes.search.searchCalls).toHaveLength(0);
    expect(results()).toHaveLength(0);
  });

  it("searches for the trimmed text when the form is submitted, with the bias read at that moment", async () => {
    const bias: Bounds = { west: 1, south: 2, east: 3, north: 4 };
    const getBias = vi.fn(() => bias);
    const { element, services } = await mountSearch({ getBias });
    services.fakes.search.setDefaultResults([NAIROBI]);

    await type(element, "  Nairobi ");
    expect(getBias).not.toHaveBeenCalled();
    await submit(element);

    expect(services.fakes.search.searchCalls).toHaveLength(1);
    expect(services.fakes.search.searchCalls[0]).toMatchObject({
      query: "Nairobi",
    });
    expect(getBias).toHaveBeenCalledOnce();
  });

  it("searches when the Search button is pressed", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI]);
    await type(element, "Nairobi");

    fireEvent.click(submitButton());
    await settle(element);

    expect(services.fakes.search.searchCalls).toHaveLength(1);
    expect(results()).toHaveLength(1);
  });

  it("keeps the Search button disabled, and does nothing, for text that is too short", async () => {
    const { element, services } = await mountSearch();

    await type(element, " N ");
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submitButton());
    await submit(element);

    expect(services.fakes.search.searchCalls).toHaveLength(0);

    await type(element, "Na");
    expect(submitButton().hasAttribute("aria-disabled")).toBe(false);
  });

  it("keeps the Search button disabled, and does nothing but say why, while no more stops fit", async () => {
    const { element, services, spoken } = await mountSearch({ full: true });

    await type(element, "Nairobi");
    expect(submitButton().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submitButton());
    expect(spoken).toEqual([
      "You can add up to 10 stops. Remove one to add another.",
    ]);
    await submit(element);

    expect(services.fakes.search.searchCalls).toHaveLength(0);
    expect(spoken).toHaveLength(2);
  });

  it("says nothing when a press on the disabled button is only for text that is too short", async () => {
    const { element, spoken } = await mountSearch();

    await type(element, "N");
    fireEvent.click(submitButton());

    expect(spoken).toEqual([]);
  });

  it("shows the Search button as busy while a search is under way, and a press asks for nothing more", async () => {
    const { element, services } = await mountSearch();
    const held = services.fakes.search.holdNext();
    await search(element, "Nairobi");

    expect(submitButton().getAttribute("aria-busy")).toBe("true");
    fireEvent.click(submitButton());
    await settle(element);
    expect(services.fakes.search.searchCalls).toHaveLength(1);

    held.resolve([NAIROBI]);
    await settle(element);
    expect(submitButton().hasAttribute("aria-busy")).toBe(false);
  });

  it("lists the places found as buttons that name the place and its second line", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI, MOMBASA]);

    await search(element, "Kenya");

    const list = screen.getByRole("list", { name: "Places found" });
    expect(list.localName).toBe("ul");
    expect(list.className).toBe(styles.resultList);
    expect(list.getAttribute("data-testid")).toBe("directions-search-results");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(results().map((button) => button.textContent)).toEqual([
      "Add Nairobi, Kenya",
      "Add Mombasa",
    ]);
  });

  it("adds the chosen place with its label and center, then empties the box and the list", async () => {
    const { element, services, addStop } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI, MOMBASA]);
    await search(element, "Kenya");

    results()[1]?.focus();
    fireEvent.click(results()[1] as HTMLElement);
    await settle(element);

    expect(document.activeElement).toBe(screen.getByRole("heading"));
    expect(addStop).toHaveBeenCalledExactlyOnceWith(MOMBASA.center, "Mombasa");
    expect(input().value).toBe("");
    expect(results()).toHaveLength(0);
  });

  it("disables the place buttons while no more stops fit, so a press adds nothing and keeps the list", async () => {
    const { element, services, addStop } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI]);
    await search(element, "Kenya");

    element.full = true;
    await element.updateComplete;
    const [place] = results() as HTMLElement[];
    expect(place?.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(place as HTMLElement);
    await settle(element);

    expect(addStop).not.toHaveBeenCalled();
    expect(results()).toHaveLength(1);
    expect(input().value).toBe("Kenya");
  });

  it("answers a typed coordinate pair without asking the provider, and offers it as a place", async () => {
    const { element, services } = await mountSearch();

    await search(element, "-26.2041, 28.0473");

    expect(services.fakes.search.searchCalls).toHaveLength(0);
    expect(results()).toHaveLength(1);
    expect(results()[0]?.textContent).toContain("Add Coordinates");
  });

  it("says when nothing matched", async () => {
    const { element } = await mountSearch();

    await search(element, "Nowhere");

    expect(
      screen.getByText("Nothing matched that search."),
    ).toBeInTheDocument();
    expect(results()).toHaveLength(0);
  });

  it("says why the search failed, and Try again asks again at once", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.failWith("invalid");
    await search(element, "Nowhere");

    expect(screen.getByText("Search failed. Try again.")).toBeInTheDocument();
    services.fakes.search.clearFailure();
    services.fakes.search.setDefaultResults([NAIROBI]);
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry.className).toBe(buttonRecipe({ variant: "quiet" }));
    retry.focus();
    fireEvent.click(retry);
    await settle(element);

    expect(document.activeElement).toBe(input());

    expect(services.fakes.search.searchCalls).toHaveLength(2);
    expect(results()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it.each([
    ["network", "Search service not reachable. Check your connection."],
    ["rate-limited", "Too many searches. Wait a moment."],
    ["unauthorized", "Access to search was refused."],
    ["server", "Search had a problem. Try later."],
  ] as const)(
    "shows what is announced for a %s failure",
    async (kind, said) => {
      const { element, services, spoken } = await mountSearch();
      services.fakes.search.failWith(kind);

      await search(element, "Nowhere");

      expect(screen.getByText(said)).toBeInTheDocument();
      expect(spoken).toEqual([said]);
    },
  );

  it("marks the unavailable line's icon with the error class and hides it from assistive technology", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.failWith("invalid");
    await search(element, "Nowhere");

    const line = screen
      .getByText("Search failed. Try again.")
      .closest("p") as HTMLElement;
    expect(line.className).toBe(styles.statusLine);
    const icon = line.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(icon?.getAttribute("class")).toContain(styles.errorIcon);
  });

  it("announces the outcome through the announcer it was given", async () => {
    const { element, services, spoken } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI, MOMBASA]);

    await search(element, "Kenya");

    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toMatch(/2/);
  });

  it("announces a failure again when Try again fails again, which a second search for the same text does not", async () => {
    const { element, services, spoken } = await mountSearch();
    services.fakes.search.failWith("invalid");
    await search(element, "Nowhere");
    expect(spoken).toHaveLength(1);

    await submit(element);
    expect(spoken).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle(element);
    expect(spoken).toHaveLength(2);
  });

  it("reads the provider, the catalog and the announcer it holds at each search", async () => {
    const { element, services } = await mountSearch();
    const other = createFakeServices();
    other.fakes.search.setDefaultResults([MOMBASA]);
    element.searchProvider = other.search;
    const said: unknown[] = [];
    element.announce = (message) => {
      said.push(message);
    };

    await search(element, "Kenya");

    expect(services.fakes.search.searchCalls).toHaveLength(0);
    expect(other.fakes.search.searchCalls).toHaveLength(1);
    expect(said).toHaveLength(1);
  });

  it("goes back to idle, and drops the old results, when the text changes", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI]);
    await search(element, "Kenya");
    expect(results()).toHaveLength(1);

    await type(element, "Kenyan");

    expect(results()).toHaveLength(0);
  });

  it("draws every word again when its content and catalog change", async () => {
    const { element } = await mountSearch();
    const afrikaans = new FakeMessageCatalog({
      language: "af",
      overrides: {
        "tools.directions.searchHeading": "Voeg 'n stop by deur te soek",
        "tools.search.label": "Soek",
      },
    });

    element.messages = afrikaans;
    element.content = placeSearchContent(afrikaans);
    await element.updateComplete;

    expect(
      screen.getByRole("heading", { name: "Voeg 'n stop by deur te soek" }),
    ).toBeInTheDocument();
    expect(submitButton().getAttribute("aria-label")).toBe("Soek");
  });

  it("drops a search that is under way when it leaves the page, and its late answer changes nothing", async () => {
    const { element, services, spoken } = await mountSearch();
    const held = services.fakes.search.holdNext();
    await search(element, "Kenya");

    element.remove();
    held.resolve([NAIROBI]);
    await vi.advanceTimersByTimeAsync(0);

    expect(spoken).toHaveLength(0);
  });

  it("is a search again when it joins the page again, with the text it had", async () => {
    const { element, services } = await mountSearch();
    services.fakes.search.setDefaultResults([NAIROBI]);
    await type(element, "Kenya");

    document.body.append(element);
    await settle(element);
    fireEvent.submit(form());
    await settle(element);

    expect(results()).toHaveLength(1);
  });
});
