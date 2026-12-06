// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createPaletteRegistry,
  type PaletteCommand,
  type PaletteGroup,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  mountOn,
  remember,
} from "./elementTestHarness";

afterEach(destroyMounted);

const GROUP: PaletteGroup = { id: "tools", title: "Tools", order: 0 };

function command(
  id: string,
  title: string,
  extra: Partial<PaletteCommand> = {},
): PaletteCommand {
  return { id, title, group: GROUP, run: () => undefined, ...extra };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

/** A map with a sheet open at its full height, so the rest of the interface is inert. */
async function mapWithFullSheet() {
  const element = container();
  const handle = mountOn(element, harness(), { tools: ["settings"] });
  await drawn(handle);
  const opener = await button(element, "Settings");
  opener.click();
  (await button(element, "Resize panel")).click();
  const map = await find(element, "[data-map-host]");
  await vi.waitFor(() => expect(map.closest("[inert]")).not.toBeNull());
  return { element, handle, opener };
}

describe("openPalette on a mounted map", () => {
  it("shows a modal dialog over a full sheet, with focus in the labelled field and a registered command listed", async () => {
    const { element, handle } = await mapWithFullSheet();
    handle.registerCommands(() => [command("go.north", "Go north")]);

    handle.openPalette();

    const dialog = await find(element, "dialog");
    expect(dialog.hasAttribute("open")).toBe(true);
    // Beside the chrome and outside its slots, which a full sheet makes inert.
    expect(dialog.parentElement?.parentElement).toBe(element);
    expect(dialog.closest("[inert]")).toBeNull();
    const field = await find(element, 'input[role="combobox"]');
    expect(field.getAttribute("aria-label")).toBe("Find a place or a command");
    expect(document.activeElement).toBe(field);
    await vi.waitFor(() =>
      expect(
        [...element.querySelectorAll('[role="option"]')].map(
          (option) => option.textContent,
        ),
      ).toContainEqual(expect.stringContaining("Go north")),
    );
  });

  it("closes on Escape and leaves the sheet beneath open", async () => {
    const { element, handle } = await mapWithFullSheet();
    handle.registerCommands(() => [command("go.north", "Go north")]);
    handle.openPalette();
    const field = await find(element, 'input[role="combobox"]');

    field.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );

    const dialog = await find(element, "dialog");
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(
      (await find(element, '[data-chrome="sheet"]')).getAttribute(
        "data-detent",
      ),
    ).toBe("full");
  });

  it("returns focus to the control it was opened from", async () => {
    const { element, handle } = await mapWithFullSheet();
    const close = await button(element, "Close");
    close.focus();
    handle.openPalette();
    const dialog = (await find(element, "dialog")) as HTMLDialogElement;
    expect(document.activeElement).not.toBe(close);

    dialog.close();

    expect(document.activeElement).toBe(close);
  });

  it("adds nothing to the page until it is first opened", async () => {
    const element = container();
    const handle = mountOn(element, harness(), { tools: ["settings"] });
    await drawn(handle);
    await button(element, "Settings");

    expect(element.querySelector("dialog")).toBeNull();
    handle.openPalette();
    expect(element.querySelector("dialog")).not.toBeNull();
  });

  it("does nothing before the interface has drawn", () => {
    const element = container();
    const handle = mountOn(element, harness(), { tools: ["settings"] });

    handle.openPalette();

    expect(element.querySelector("dialog")).toBeNull();
  });

  it("does nothing, and adds nothing, after destroy", async () => {
    const element = container();
    const handle = mountOn(element, harness(), { tools: ["settings"] });
    await drawn(handle);
    await button(element, "Settings");
    handle.destroy();

    handle.openPalette();
    const stop = handle.registerCommands(() => [command("a", "Alpha")]);

    expect(element.querySelector("dialog")).toBeNull();
    expect(() => stop()).not.toThrow();
  });

  it("adds no source to the registry after destroy", async () => {
    const registry = createPaletteRegistry();
    const element = container();
    const handle = remember(
      mount(element, {}, harness().dependencies, { commands: registry }),
    );
    handle.destroy();

    handle.registerCommands(() => [command("a", "Alpha")]);

    expect(registry.commands()).toEqual([]);
  });

  it("takes the dialog down with the map, open or not", async () => {
    const { element, handle } = await mapWithFullSheet();
    handle.openPalette();
    await find(element, "dialog");

    handle.destroy();

    expect(element.querySelector("dialog")).toBeNull();
  });
});
