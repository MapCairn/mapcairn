// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  ClipboardFailureReason,
  FakeMapAdapter,
  SearchResult,
} from "@mapcairn/core";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
  buttonNamed,
  byTestId,
  DRAW_WAIT_MS,
  named,
  pressButton,
  pressTestId,
  untilGone,
  untilShown,
} from "../drive";
import type { Scenario, Steps } from "../scenario";
import { drawing } from "./draw";

/** The address the lookup finds, where the pin is dropped. */
const ADDRESS: SearchResult = {
  id: "address",
  label: "12 Long Street, Cape Town",
  centre: { lat: -33.9249, lng: 18.4241 },
};

/** Points of the line the shapes list shows. */
const SHAPE_POINTS = 3;

/** The tools every panel scenario offers, so the sheet lists every section. */
const SHEET_TOOLS = "layers settings draw";

/** Opens the layers sheet, which holds the basemaps, the pin and the export. */
async function openSheet({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.bar.layers");
  await untilShown(element, "sheet-section-pin");
}

/** Opens the sheet and drops a pin at the map's centre. */
async function dropPin(steps: Steps): Promise<void> {
  await openSheet(steps);
  await pressTestId(steps.element, "drop-pin-button");
  await byTestId(steps.element, "pin-card");
}

/** Drops a pin and asks for its address. */
async function lookUp(steps: Steps): Promise<void> {
  await dropPin(steps);
  await pressTestId(steps.element, "pin-lookup");
}

/** A pin whose copy fails for the reason given. */
function copyFailing(reason: ClipboardFailureReason): Scenario {
  return {
    tools: SHEET_TOOLS,
    script: ({ fakes }) => fakes.clipboard.failWith(reason),
    play: async (steps) => {
      await dropPin(steps);
      await pressTestId(steps.element, "pin-copy");
      await byTestId(steps.element, "pin-copy-feedback");
    },
  };
}

/** The states of the pin card, with a failed copy for each reason the clipboard gives. */
export const PIN_COPY_FAILURES: Readonly<
  Record<ClipboardFailureReason, Scenario>
> = {
  denied: copyFailing("denied"),
  unsupported: copyFailing("unsupported"),
  failed: copyFailing("failed"),
};

/** The states of the pin and of the panel that holds it. */
export const PIN_SCENARIOS = {
  NoPin: { tools: SHEET_TOOLS, play: openSheet },
  PinDropped: { tools: SHEET_TOOLS, play: dropPin },
  PinCopied: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await dropPin(steps);
      await pressTestId(steps.element, "pin-copy");
      await byTestId(steps.element, "pin-copy-feedback");
    },
  },
  CopyDenied: PIN_COPY_FAILURES.denied,
  CopyUnsupported: PIN_COPY_FAILURES.unsupported,
  CopyFailed: PIN_COPY_FAILURES.failed,
  LookingUp: {
    tools: SHEET_TOOLS,
    script: ({ fakes }) => {
      fakes.search.holdNext();
    },
    play: async (steps) => {
      await lookUp(steps);
      await byTestId(steps.element, "pin-address-loading");
    },
  },
  AddressFound: {
    tools: SHEET_TOOLS,
    script: ({ fakes }) => fakes.search.setReverseResult(ADDRESS),
    play: async (steps) => {
      await lookUp(steps);
      await byTestId(steps.element, "pin-address");
    },
  },
  NoAddress: {
    tools: SHEET_TOOLS,
    script: ({ fakes }) => fakes.search.setReverseResult(null),
    play: async (steps) => {
      await lookUp(steps);
      await byTestId(steps.element, "pin-address");
    },
  },
  AddressLookupFailed: {
    tools: SHEET_TOOLS,
    script: ({ fakes }) => fakes.search.failWith("invalid"),
    play: async (steps) => {
      await lookUp(steps);
      await byTestId(steps.element, "pin-address-error");
    },
  },
  PinCleared: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await dropPin(steps);
      await pressTestId(steps.element, "pin-clear");
      await untilGone(steps.element, "pin-card");
    },
  },
} as const satisfies Record<string, Scenario>;

/** Opens Settings and waits for its section. */
async function openSettings({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.bar.settings");
  await untilShown(element, "sheet-section-settings");
}

/** Opens Settings and chooses an option of a segmented control by the message key of its name. */
function choosing(group: "settings.theme.dark" | "settings.units.imperial") {
  return async (steps: Steps): Promise<void> => {
    await openSettings(steps);
    const option = await within(steps.element).findByRole(
      "radio",
      { name: named(group) },
      { timeout: DRAW_WAIT_MS },
    );
    await userEvent.click(option);
  };
}

/** The states of Settings. */
export const SETTINGS_SCENARIOS = {
  Settings: { tools: SHEET_TOOLS, play: openSettings },
  DarkTheme: { tools: SHEET_TOOLS, play: choosing("settings.theme.dark") },
  ImperialUnits: {
    tools: SHEET_TOOLS,
    play: choosing("settings.units.imperial"),
  },
  Help: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await openSettings(steps);
      await byTestId(steps.element, "help-keyboard");
    },
  },
} as const satisfies Record<string, Scenario>;

/** The states of the basemap picker and of saving the map as an image. */
export const SHEET_SCENARIOS = {
  Basemaps: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await openSheet(steps);
      await byTestId(steps.element, "sheet-section-basemap");
    },
  },
  Export: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await openSheet(steps);
      await byTestId(steps.element, "save-image-button");
    },
  },
  ExportSaving: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await openSheet(steps);
      const map = steps.services.fakes.maps[0] as FakeMapAdapter;
      // A real engine takes a while to draw the image. The fake answers at
      // once, so the story holds the answer back to show the button busy.
      map.toImage = () => new Promise<Blob>(() => undefined);
      await pressTestId(steps.element, "save-image-button");
      await waitFor(() =>
        expect(
          within(steps.element).getByTestId("save-image-button"),
        ).toHaveAttribute("aria-busy", "true"),
      );
    },
  },
  ExportFailed: {
    tools: SHEET_TOOLS,
    expectedConsoleErrors: [/The map image could not be saved/],
    play: async (steps) => {
      await openSheet(steps);
      (steps.services.fakes.maps[0] as FakeMapAdapter).failNextImage();
      await pressTestId(steps.element, "save-image-button");
      await byTestId(steps.element, "export-error");
    },
  },
  ShapesListed: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await drawing("line", SHAPE_POINTS)(steps);
      await pressTestId(steps.element, "draw-shapes");
      await byTestId(steps.element, "shapes-list");
    },
  },
  ShapesEmpty: {
    tools: SHEET_TOOLS,
    play: async (steps) => {
      await pressButton(steps.element, "chrome.bar.draw");
      await pressTestId(steps.element, "draw-shapes");
      await byTestId(steps.element, "shapes-empty");
    },
  },
} as const satisfies Record<string, Scenario>;

/** The credits popover, when it is showing. */
function creditsPopover(element: HTMLElement): HTMLElement | null {
  return element.querySelector('[data-chrome="attribution-popover"]');
}

/** Whether the credits are showing. They show for a few seconds when the map draws, then close. */
function creditsShowing(element: HTMLElement): boolean {
  return creditsPopover(element)?.checkVisibility() === true;
}

/** The states of the credits popover. */
export const CREDITS_SCENARIOS = {
  Credits: {
    tools: SHEET_TOOLS,
    play: async ({ element }) => {
      const opener = await buttonNamed(element, "chrome.attribution.label");
      if (!creditsShowing(element)) {
        await userEvent.click(opener);
      }
      await waitFor(() => expect(creditsShowing(element)).toBe(true), {
        timeout: DRAW_WAIT_MS,
      });
    },
  },
} as const satisfies Record<string, Scenario>;
