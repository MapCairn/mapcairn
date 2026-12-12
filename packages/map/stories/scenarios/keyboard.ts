// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The keyboard paths of the bar, the sheet, the draw toolbar, the command
 * palette and search, as stories with a `play` function: each one drives the
 * real element with the keyboard alone and checks where focus goes. They run
 * in the workbench (the Interactions panel shows each step) over the core
 * fakes, with no map engine.
 */
import type { SearchResult } from "@mapcairn/core";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
  paletteKeyPlatform,
  paletteShortcutOf,
} from "../../src/palette/paletteShortcut";
import {
  buttonNamed,
  byTestId,
  DRAW_WAIT_MS,
  named,
  untilShown,
} from "../drive";
import type { Scenario } from "../scenario";

/** The search input's test id. */
const SEARCH_INPUT = "location-search-input";

/** The width, in pixels, of a phone: narrow enough for the sheet to be a bottom sheet with a handle. */
const PHONE_WIDTH_PX = 390;

/** The wait every step here allows for the interface to draw. */
const WAIT = { timeout: DRAW_WAIT_MS };

/** Places the fake suggestions answer with. */
const PLACES: readonly SearchResult[] = [
  {
    id: "cape-town",
    label: "Cape Town",
    secondaryLabel: "Western Cape, South Africa",
    centre: { lat: -33.9249, lng: 18.4241 },
  },
  {
    id: "capricorn",
    label: "Capricorn",
    secondaryLabel: "Limpopo, South Africa",
    centre: { lat: -23.9, lng: 29.4 },
  },
];

/** The element that has keyboard focus. */
function focused(): HTMLElement {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement)) {
    throw new Error("Nothing has focus.");
  }
  return element;
}

/** The accessible name of the control that has focus. */
function focusedName(): string {
  const element = focused();
  return (
    element.getAttribute("aria-label") ?? element.textContent?.trim() ?? ""
  );
}

/** Whether an element draws the focus ring: an outline two pixels wide or more, or a shadow. */
function drawsFocusRing(element: HTMLElement): boolean {
  const style = getComputedStyle(element);
  return (
    (style.outlineStyle !== "none" &&
      Number.parseFloat(style.outlineWidth) >= 2) ||
    (style.boxShadow !== "none" && style.boxShadow !== "")
  );
}

/** Presses Tab, checks that the control that gets focus draws the focus ring, and returns its name. */
async function tabToRingedControl(): Promise<string> {
  await userEvent.tab();
  await expect(drawsFocusRing(focused())).toBe(true);
  return focusedName();
}

/** Presses a button with Enter, as a keyboard does, after giving it focus. */
async function pressWithEnter(button: HTMLElement): Promise<void> {
  button.focus();
  await userEvent.keyboard("{Enter}");
}

/** The shortcut that opens the command palette on this platform, as a `user-event` key sequence. */
function paletteShortcutKeys(): string {
  const { keyShortcuts } = paletteShortcutOf(paletteKeyPlatform());
  const [modifier = "Control"] = keyShortcuts.split("+");
  return `{${modifier}>}k{/${modifier}}`;
}

/** The bar's buttons, in the order Tab reaches them. */
const BAR_ORDER = [
  "chrome.bar.layers",
  "chrome.bar.directions",
  "chrome.bar.draw",
  "chrome.bar.settings",
] as const;

/** The arrow key that moves to the next item of a group, which the reading direction decides. */
function nextArrow(element: HTMLElement): string {
  return getComputedStyle(element).direction === "rtl"
    ? "{ArrowLeft}"
    : "{ArrowRight}";
}

/** The arrow key that moves to the previous item of a group. */
function previousArrow(element: HTMLElement): string {
  return getComputedStyle(element).direction === "rtl"
    ? "{ArrowRight}"
    : "{ArrowLeft}";
}

/** The tool names of a map with the command palette's button and every tool. */
const ALL_TOOLS = "search layers directions draw locate settings commands";

/** The states of the keyboard paths. */
export const KEYBOARD_SCENARIOS = {
  BarTabOrder: {
    tools: "layers directions draw settings",
    play: async ({ element }) => {
      (await buttonNamed(element, BAR_ORDER[0])).focus();
      const names = [focusedName()];
      for (let step = 1; step < BAR_ORDER.length; step += 1) {
        names.push(await tabToRingedControl());
      }
      await expect(names).toHaveLength(BAR_ORDER.length);
      for (const [index, key] of BAR_ORDER.entries()) {
        await expect(names[index]).toMatch(named(key));
      }
    },
  },
  SheetDetents: {
    tools: "layers",
    configure: (element) => {
      element.style.maxInlineSize = `${PHONE_WIDTH_PX}px`;
    },
    play: async ({ element }) => {
      await pressWithEnter(await buttonNamed(element, "chrome.bar.layers"));
      const sheet = await byTestId(element, "map-options-sheet");
      const handle = await within(sheet).findByRole(
        "button",
        { name: named("chrome.sheet.resize") },
        WAIT,
      );
      handle.focus();
      const opened = sheet.dataset.detent;
      await userEvent.keyboard("{ArrowUp}");
      await waitFor(() => expect(sheet.dataset.detent).not.toBe(opened), WAIT);
      await userEvent.keyboard("{ArrowDown}");
      await waitFor(() => expect(sheet.dataset.detent).toBe(opened), WAIT);
    },
  },
  DrawToolbar: {
    tools: "draw",
    play: async ({ element }) => {
      await pressWithEnter(await buttonNamed(element, "chrome.bar.draw"));
      await untilShown(element, "draw-toolbar");
      const shapes = await within(element).findAllByRole("radio", {}, WAIT);
      const [first, second] = shapes;
      await waitFor(() => expect(focused()).toBe(first), WAIT);
      await userEvent.keyboard(nextArrow(element));
      await waitFor(() => expect(focused()).toBe(second), WAIT);
      await userEvent.keyboard(previousArrow(element));
      await waitFor(() => expect(focused()).toBe(first), WAIT);
    },
  },
  PaletteShortcut: {
    tools: ALL_TOOLS,
    play: async ({ element }) => {
      const opener = await buttonNamed(element, "chrome.bar.layers");
      opener.focus();
      await userEvent.keyboard(paletteShortcutKeys());
      const dialog = await within(element).findByRole("dialog", {}, WAIT);
      const options = () => within(dialog).getAllByRole("option");
      const all = options().length;
      await userEvent.keyboard("sett");
      await waitFor(() => expect(options().length).toBeLessThan(all), WAIT);
      await userEvent.keyboard("{ArrowDown}");
      const selected = options().find(
        (option) => option.getAttribute("aria-selected") === "true",
      );
      await expect(selected).toBeDefined();
      await userEvent.keyboard("{Escape}");
      await waitFor(
        () => expect(within(element).queryByRole("dialog")).toBeNull(),
        WAIT,
      );
      await expect(focused()).toBe(opener);
    },
  },
  SearchCombobox: {
    tools: "search",
    script: ({ fakes }) => fakes.suggestions.setDefaultResults(PLACES),
    play: async ({ element }) => {
      const input = await byTestId(element, SEARCH_INPUT);
      input.focus();
      await userEvent.keyboard("Cap");
      await untilShown(element, "location-search-results");
      // Suggestions for each letter arrive in turn, and an answer that no longer
      // lists the active place clears it, so press again until the list has
      // settled and an option is active.
      await waitFor(async () => {
        await userEvent.keyboard("{ArrowDown}");
        await expect(
          input.getAttribute("aria-activedescendant"),
        ).not.toBeNull();
      }, WAIT);
      await userEvent.keyboard("{Escape}");
      await waitFor(
        () => expect(input.getAttribute("aria-expanded")).toBe("false"),
        WAIT,
      );
      await expect(focused()).toBe(input);
    },
  },
} as const satisfies Record<string, Scenario>;
