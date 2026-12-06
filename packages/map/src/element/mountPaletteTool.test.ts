// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The `"commands"` tool of a mounted map: the bar's Commands button and the
 * shortcut that open the palette, and Help's line for the shortcut. The dialog
 * itself is tested in `PaletteElement.test.ts`.
 */
import { FakeSearchProvider } from "@mapcairn/core";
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
): Promise<{ element: HTMLElement; handle: MapHandle }> {
  const element = container();
  const handle = remember(mount(element, options, harness().dependencies));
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

  it("is not claimed again while the palette is open", async () => {
    runOn("Win32");
    const { element } = await mapWith({ tools: ["commands"] });
    press(region(element), { key: "k", ctrlKey: true });
    await vi.waitFor(() => expect(isOpen(element)).toBe(true));
    const field = element.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    const event = press(field, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
  });

  it("stops listening when the map is taken down", async () => {
    runOn("Win32");
    const { element, handle } = await mapWith({ tools: ["commands"] });
    const target = region(element);

    handle.destroy();
    const event = press(target, { key: "k", ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
  });
});
