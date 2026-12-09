// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The `"commands"` tool of a mounted map: the Commands button (in the search
 * pill, or in the bar for a map with no search) and the shortcut that open the palette, and Help's line for the shortcut. The dialog
 * itself is tested in `PaletteElement.test.ts`.
 */
import { FakeDevicePreferences, FakeSearchProvider } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  hasButton,
  mount,
  remember,
} from "./elementTestHarness";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

/** Pretends the page runs on a platform, as `navigator.platform` says it. */
function runOn(platform: "MacIntel" | "Win32"): void {
  vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
}

async function mapWith(
  options: MapCairnOptions,
  preferences?: FakeDevicePreferences,
): Promise<{ element: HTMLElement; handle: MapHandle }> {
  const element = container();
  const { dependencies } = harness();
  const handle = remember(
    mount(
      element,
      options,
      preferences === undefined
        ? dependencies
        : {
            ...dependencies,
            decorateServices: (services) => ({ ...services, preferences }),
          },
    ),
  );
  await drawn(handle);
  await vi.waitFor(() =>
    expect(element.querySelector("[data-map-host]")).not.toBeNull(),
  );
  return { element, handle };
}

const dialogOf = (element: HTMLElement) =>
  element.querySelector("dialog") as HTMLDialogElement | null;

const isOpen = (element: HTMLElement) =>
  dialogOf(element)?.hasAttribute("open") ?? false;

/** Presses a key on `target` and returns the event, so a test can see whether it was claimed. */
function press(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

const region = (element: HTMLElement) =>
  element.querySelector("[data-map-host]") as HTMLElement;

describe("the Commands button", () => {
  it("is named, says its shortcut, opens the dialog and gets focus back", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    const commands = await button(element, "Commands");
    expect(commands.getAttribute("aria-keyshortcuts")).toBe("Control+K");
    expect(commands.getAttribute("aria-haspopup")).toBe("dialog");

    // A click that does not focus the button, as in Safari and Firefox on macOS.
    commands.click();
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
    press(dialogOf(element) as HTMLElement, { key: "Escape" });

    await vi.waitFor(() => expect(isOpen(element)).toBe(false));
    expect(document.activeElement).toBe(commands);
  });

  it("names Command and K on an Apple platform", async () => {
    runOn("MacIntel");
    const { element } = await mapWith({ tools: ["commands"] });

    expect(
      (await button(element, "Commands")).getAttribute("aria-keyshortcuts"),
    ).toBe("Meta+K");
  });

  it("is the only button of a bar that names only the tool", async () => {
    const { element } = await mapWith({ tools: ["commands"] });

    await button(element, "Commands");
    const bar = element.querySelector('[data-testid="tool-bar"]');
    expect(bar?.querySelectorAll("button")).toHaveLength(1);
  });

  it("is last, after Settings", async () => {
    const { element } = await mapWith({ tools: ["commands", "settings"] });

    await button(element, "Commands");
    const names = [
      ...(element
        .querySelector('[data-testid="tool-bar"]')
        ?.querySelectorAll("button") ?? []),
    ].map((candidate) => candidate.textContent?.trim());
    expect(names).toEqual(["Settings", "Commands"]);
  });

  it("is not there when the page does not name the tool", async () => {
    const { element } = await mapWith({ tools: ["settings"] });

    await button(element, "Settings");
    expect(hasButton(element, "Commands")).toBe(false);
  });
});

describe("the shortcut", () => {
  it("opens the palette with Ctrl and K elsewhere, and claims the key", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    const event = press(region(element), { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("opens the palette with Command and K on an Apple platform, and not with Ctrl", async () => {
    runOn("MacIntel");
    const { element } = await mapWith({ tools: ["commands"] });

    const ctrl = press(region(element), { key: "k", ctrlKey: true });
    expect(ctrl.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();

    const meta = press(region(element), { key: "k", metaKey: true });
    expect(meta.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("works from the search box and from the open sheet, which are in the map", async () => {
    runOn("Win32");
    const { element } = await mapWith({
      tools: ["commands", "search", "settings"],
      services: { search: new FakeSearchProvider() },
    });
    const box = element.querySelector("input") as HTMLInputElement;

    press(box, { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));

    press(dialogOf(element) as HTMLElement, { key: "Escape" });
    await vi.waitFor(() => expect(isOpen(element)).toBe(false));
    (await button(element, "Settings")).click();
    const section = await vi.waitFor(() => {
      const found = element.querySelector(
        '[data-testid="sheet-section-settings"]',
      );
      expect(found).not.toBeNull();
      return found as Element;
    });
    press(section, { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("does nothing when the page does not name the tool", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["settings"] });

    const event = press(region(element), { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();
  });

  it("never takes the key from a field of the page outside the map", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });
    const outside = document.createElement("input");
    document.body.append(outside);

    const event = press(outside, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();
  });

  it("opens only the map that has focus when the page has two", async () => {
    runOn("Win32");
    const first = await mapWith({ tools: ["commands"] });
    const second = await mapWith({ tools: ["commands"] });

    press(region(first.element), { key: "k", ctrlKey: true });

    await vi.waitFor(() => expect(isOpen(first.element)).toBe(true));
    expect(dialogOf(second.element)).toBeNull();
  });

  it("leaves a key pressed during composition, or with Shift or Alt, alone", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    for (const init of [
      { isComposing: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      const event = press(region(element), {
        key: "k",
        ctrlKey: true,
        ...init,
      });
      expect(event.defaultPrevented).toBe(false);
    }
    expect(dialogOf(element)).toBeNull();
  });

  it("is claimed again while the palette is open, so the browser's own Ctrl+K does not run over the dialog, and opens nothing more", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });
    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
    const field = element.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;
    field.value = "be";

    const event = press(field, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    expect(element.querySelectorAll("dialog")).toHaveLength(1);
    expect(field.value).toBe("be");
  });

  it("opens from a key of a layout whose K is not a Latin letter", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    const event = press(region(element), {
      key: "л",
      code: "KeyK",
      ctrlKey: true,
    });

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("opens again at once after Escape, before the dialog has finished closing", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });
    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
    const field = element.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    press(dialogOf(element) as HTMLElement, { key: "Escape" });
    const event = press(field, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("ignores an event with no key, as a browser's autofill sends", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    const event = press(region(element), { ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();
  });

  it("stops listening when the map is taken down: the listener's own signal is aborted", async () => {
    runOn("Win32");
    const element = container();
    const added = vi.spyOn(element, "addEventListener");
    const handle = remember(
      mount(element, { tools: ["commands"] }, harness().dependencies),
    );
    await drawn(handle);
    await vi.waitFor(() => expect(region(element)).not.toBeNull());
    const signals = keydownSignals(added);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.some((signal) => signal.aborted)).toBe(false);

    handle.destroy();

    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(press(element, { key: "k", ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
  });
});

/** The abort signals of the `keydown` listeners a spy saw added. */
function keydownSignals(spy: {
  readonly mock: { readonly calls: readonly (readonly unknown[])[] };
}): AbortSignal[] {
  return spy.mock.calls.flatMap(([type, , options]) =>
    type === "keydown" &&
    typeof options === "object" &&
    options !== null &&
    "signal" in options &&
    options.signal instanceof AbortSignal
      ? [options.signal]
      : [],
  );
}

describe("the dialog's footer", () => {
  const footer = (element: HTMLElement) =>
    element.querySelector('[data-testid="palette-footer"]');

  it("names the shortcut where there is a fine pointer, and so a keyboard", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));

    expect(footer(element)?.textContent).toBe("Ctrl + K");
  });

  it("is left out on a touch screen, where there is no keyboard to press it on", async () => {
    runOn("Win32");
    const { element } = await mapWith(
      { tools: ["commands"] },
      new FakeDevicePreferences({ finePointer: false }),
    );

    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));

    expect(footer(element)).toBeNull();
  });

  it("follows the pointer when it changes between two openings", async () => {
    runOn("Win32");
    const preferences = new FakeDevicePreferences({ finePointer: false });
    const { element } = await mapWith({ tools: ["commands"] }, preferences);
    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
    press(dialogOf(element) as HTMLElement, { key: "Escape" });
    await vi.waitFor(() => expect(isOpen(element)).toBe(false));

    preferences.set({ finePointer: true });
    press(region(element), { key: "k", ctrlKey: true });

    await vi.waitFor(() =>
      expect(footer(element)?.textContent).toBe("Ctrl + K"),
    );
  });
});

describe("the shortcut of a map that is the whole page", () => {
  it("works from a fresh load, with focus on the page itself", async () => {
    runOn("Win32");
    const { element } = await mapWith({
      tools: ["commands"],
      mainLandmark: true,
    });

    const event = press(document.body, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
  });

  it("still leaves a key typed in a field outside the map alone", async () => {
    runOn("Win32");
    const { element } = await mapWith({
      tools: ["commands"],
      mainLandmark: true,
    });
    const outside = document.createElement("input");
    document.body.append(outside);

    const event = press(outside, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();
  });

  it("leaves a key typed in an editable region or a text area outside the map alone", async () => {
    runOn("Win32");
    const { element } = await mapWith({
      tools: ["commands"],
      mainLandmark: true,
    });
    const notes = document.createElement("textarea");
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    document.body.append(notes, editable);

    expect(press(notes, { key: "k", ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(press(editable, { key: "k", ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(dialogOf(element)).toBeNull();
  });

  it("stops listening on the page when the map is taken down: the listener's own signal is aborted", async () => {
    runOn("Win32");
    const added = vi.spyOn(document, "addEventListener");
    const { handle } = await mapWith({
      tools: ["commands"],
      mainLandmark: true,
    });
    const signals = keydownSignals(added);
    expect(signals.length).toBeGreaterThan(0);

    handle.destroy();

    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(
      press(document.body, { key: "k", ctrlKey: true }).defaultPrevented,
    ).toBe(false);
  });

  it("is left to the map's own element when the map is not the page", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });

    const event = press(document.body, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(dialogOf(element)).toBeNull();
  });
});
