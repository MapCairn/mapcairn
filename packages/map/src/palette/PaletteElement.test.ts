// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { PaletteCommand, PaletteGroup } from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ENGLISH_MESSAGES,
  mountElement,
  unmountElements,
} from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import type { PaletteElement } from "./PaletteElement";
import { PALETTE_ANNOUNCE_DELAY_MS, PALETTE_PAGE_ROWS } from "./PaletteElement";
import { paletteContent } from "./paletteContent";
import { paletteShortcutOf } from "./paletteShortcut";

const tags = definePrivateElements();

afterEach(() => {
  unmountElements();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const TOOLS: PaletteGroup = { id: "tools", title: "Tools", order: 0 };
const STYLE: PaletteGroup = { id: "style", title: "Map style", order: 1 };

function command(
  id: string,
  title: string,
  extra: Partial<PaletteCommand> = {},
): PaletteCommand {
  return { id, title, group: TOOLS, run: () => undefined, ...extra };
}

interface Made {
  readonly element: PaletteElement;
  readonly focusMap: ReturnType<typeof vi.fn<() => void>>;
  /** The commands the registry gives, which a test may replace. */
  commands: readonly PaletteCommand[];
}

/** A palette made as `createMountedPalette` makes it, drawn and not yet opened. */
async function made(commands: readonly PaletteCommand[]): Promise<Made> {
  const result: Made = {
    element: document.createElement(tags.palette) as PaletteElement,
    focusMap: vi.fn<() => void>(),
    commands,
  };
  result.element.content = paletteContent(ENGLISH_MESSAGES, true);
  result.element.messages = ENGLISH_MESSAGES;
  result.element.readCommands = () => result.commands;
  result.element.focusMap = result.focusMap;
  await mountElement(result.element);
  return result;
}

async function settle(element: PaletteElement): Promise<void> {
  await element.updateComplete;
}

/** Opens the palette from a button that has focus, and returns that button. */
async function openFrom(
  { element }: Made,
  opener: HTMLElement = focusableButton(),
): Promise<HTMLElement> {
  opener.focus();
  element.open();
  await settle(element);
  return opener;
}

function focusableButton(): HTMLButtonElement {
  const opener = document.createElement("button");
  opener.textContent = "Opener";
  document.body.append(opener);
  return opener;
}

const dialog = () => screen.getByTestId("palette") as HTMLDialogElement;
const input = () => screen.getByTestId("palette-input") as HTMLInputElement;
const options = () =>
  within(screen.getByTestId("palette-list")).queryAllByRole("option");
const titles = () =>
  options().map((option) => option.querySelector("bdi")?.textContent);
const activeId = () => input().getAttribute("aria-activedescendant");
const activeTitle = () =>
  document.getElementById(activeId() ?? "")?.querySelector("bdi")?.textContent;
const status = () => screen.getByTestId("live-region-polite").textContent;

function key(
  element: PaletteElement,
  name: string,
  init: KeyboardEventInit = {},
) {
  const notPrevented = fireEvent.keyDown(input(), { key: name, ...init });
  return { notPrevented, done: settle(element) };
}

async function press(
  element: PaletteElement,
  name: string,
  init: KeyboardEventInit = {},
): Promise<boolean> {
  const { notPrevented, done } = key(element, name, init);
  await done;
  return notPrevented;
}

async function type(element: PaletteElement, text: string): Promise<void> {
  fireEvent.input(input(), { target: { value: text } });
  await settle(element);
}

const ALPHABET = ["Alpha", "Beta", "Gamma"].map((title) =>
  command(title.toLowerCase(), title),
);

describe("the cue that there are more rows", () => {
  it("is drawn right after the list, hidden from assistive technology", async () => {
    const { element } = await made([command("one", "One")]);
    const cue = element.querySelector('[data-testid="palette-more"]');
    expect(cue?.getAttribute("aria-hidden")).toBe("true");
    expect(cue?.previousElementSibling).toBe(
      screen.getByTestId("palette-list"),
    );
  });

  it("follows what the list has left to scroll to", async () => {
    const { element } = await made([command("one", "One")]);
    const list = screen.getByTestId("palette-list");
    for (const [name, value] of Object.entries({
      scrollTop: 0,
      clientHeight: 100,
      scrollHeight: 400,
    })) {
      Object.defineProperty(list, name, { value, configurable: true });
    }
    element.requestUpdate();
    await settle(element);
    expect(list.dataset.scrollMore).toBe("below");
  });
});

describe("the footer", () => {
  it("names the shortcut for the platform when the page has one", async () => {
    const palette = await made(ALPHABET);
    palette.element.content = paletteContent(
      ENGLISH_MESSAGES,
      true,
      paletteShortcutOf("apple"),
    );
    await openFrom(palette);

    expect(screen.getByTestId("palette-footer").textContent).toBe(
      "Command + K",
    );
  });

  it("is not drawn when the page has no shortcut", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    expect(screen.queryByTestId("palette-footer")).toBeNull();
  });
});

describe("opening the dialog", () => {
  it("shows a modal dialog named by its heading, with focus in the labelled field", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    expect(dialog().hasAttribute("open")).toBe(true);
    expect(dialog().getAttribute("aria-labelledby")).toBe(
      screen.getByRole("heading", { name: "Commands" }).id,
    );
    expect(
      screen.getByRole("combobox", { name: "Find a place or a command" }),
    ).toBe(document.activeElement);
    expect(palette.element.isOpen).toBe(true);
  });

  it("keeps the list out of the tab order, so a list long enough to scroll is not a stop of its own", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    expect(screen.getByTestId("palette-list").getAttribute("tabindex")).toBe(
      "-1",
    );
  });

  it("lists the commands in groups named by their titles, with the first row active", async () => {
    const palette = await made([
      command("a", "Open Layers"),
      command("b", "Light", { group: STYLE }),
    ]);
    await openFrom(palette);

    const groups = screen.getAllByRole("group");
    expect(
      groups.map((group) => group.getAttribute("aria-labelledby")),
    ).toEqual(groups.map((group) => group.firstElementChild?.id));
    expect(groups.map((group) => group.firstElementChild?.textContent)).toEqual(
      ["Tools", "Map style"],
    );
    expect(titles()).toEqual(["Open Layers", "Light"]);
    expect(activeTitle()).toBe("Open Layers");
    expect(input().getAttribute("aria-expanded")).toBe("true");
  });

  it("shows a row's state and keeps a title in another script isolated from the line around it", async () => {
    const palette = await made([command("a", "שכבת מפה", { detail: "On" })]);
    await openFrom(palette);

    expect(options()[0]?.querySelector("bdi")?.textContent).toBe("שכבת מפה");
    expect(options()[0]?.textContent).toContain("On");
  });

  it("reads the commands each time it opens", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    palette.element.close();
    palette.commands = [command("delta", "Delta")];

    await openFrom(palette);

    expect(titles()).toEqual(["Delta"]);
  });

  it("does nothing when opened again while it is open", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await type(palette.element, "be");

    palette.element.open();
    await settle(palette.element);

    expect(input().value).toBe("be");
  });

  it("keeps the first opener when opened again while it is open", async () => {
    const palette = await made(ALPHABET);
    const opener = await openFrom(palette);

    palette.element.open();
    palette.element.close();

    expect(document.activeElement).toBe(opener);
  });

  it("starts with an empty field each time it opens", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await type(palette.element, "be");
    palette.element.close();

    await openFrom(palette);

    expect(input().value).toBe("");
    expect(titles()).toEqual(["Alpha", "Beta", "Gamma"]);
  });
});

describe("finding commands", () => {
  it("makes the first row active again when the query changes, whatever row was active", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await press(palette.element, "ArrowDown");
    expect(activeTitle()).toBe("Beta");

    await type(palette.element, " ");

    expect(titles()).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(activeTitle()).toBe("Alpha");
  });

  it("filters as the person types and makes the first match active", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await press(palette.element, "ArrowDown");

    await type(palette.element, "ga");

    expect(titles()).toEqual(["Gamma"]);
    expect(activeTitle()).toBe("Gamma");
  });

  it("says there are no results, in words, and lists nothing", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await type(palette.element, "zzz");

    expect(options()).toHaveLength(0);
    expect(input().hasAttribute("aria-activedescendant")).toBe(false);
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByTestId("palette-empty").hasAttribute("hidden")).toBe(
      false,
    );
    expect(screen.getByTestId("palette-empty").textContent).toBe("No results");
  });

  it("matches a keyword and the title of the group", async () => {
    const palette = await made([
      command("a", "Open Layers", { keywords: ["stack"] }),
      command("b", "Light", { group: STYLE }),
    ]);
    await openFrom(palette);

    await type(palette.element, "stack");
    expect(titles()).toEqual(["Open Layers"]);
    await type(palette.element, "style");
    expect(titles()).toEqual(["Light"]);
  });
});

describe("moving the active row", () => {
  it("moves with the arrows and wraps, while focus stays in the field", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await press(palette.element, "ArrowDown");
    expect(activeTitle()).toBe("Beta");
    await press(palette.element, "ArrowDown");
    await press(palette.element, "ArrowDown");
    expect(activeTitle()).toBe("Alpha");
    await press(palette.element, "ArrowUp");
    expect(activeTitle()).toBe("Gamma");
    expect(document.activeElement).toBe(input());
    expect(
      options().map((option) => option.getAttribute("aria-selected")),
    ).toEqual(["false", "false", "true"]);
  });

  it("reads the registry once for each arrow key and once for each typed change", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    const read = vi.fn(() => palette.commands);
    palette.element.readCommands = read;

    await press(palette.element, "ArrowDown");
    expect(read).toHaveBeenCalledTimes(1);
    expect(activeTitle()).toBe("Beta");

    read.mockClear();
    await press(palette.element, "ArrowUp");
    expect(read).toHaveBeenCalledTimes(1);
    expect(activeTitle()).toBe("Alpha");

    read.mockClear();
    await type(palette.element, "a");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("draws the registry as it is after a refresh that follows an arrow key", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    key(palette.element, "ArrowDown");
    palette.commands = [...ALPHABET, command("delta", "Delta")];
    palette.element.refresh();
    await settle(palette.element);

    expect(titles()).toEqual(["Alpha", "Beta", "Gamma", "Delta"]);
    expect(activeTitle()).toBe("Beta");
  });

  it("numbers each option by its place in the list, one number for each row", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    expect(options().map((option) => option.id.split("-option-")[1])).toEqual([
      "0",
      "1",
      "2",
    ]);
  });

  it("moves by a page with Page Down and Page Up, stopping at the ends", async () => {
    const many = Array.from({ length: PALETTE_PAGE_ROWS * 2 }, (_, index) =>
      command(`c${index}`, `Row ${String(index).padStart(2, "0")}`),
    );
    const palette = await made(many);
    await openFrom(palette);

    await press(palette.element, "PageDown");
    expect(activeTitle()).toBe(
      `Row ${String(PALETTE_PAGE_ROWS).padStart(2, "0")}`,
    );
    await press(palette.element, "PageDown");
    await press(palette.element, "PageDown");
    expect(activeTitle()).toBe(`Row ${String(many.length - 1)}`);
    await press(palette.element, "PageUp");
    expect(activeTitle()).toBe(
      `Row ${String(many.length - 1 - PALETTE_PAGE_ROWS).padStart(2, "0")}`,
    );
  });

  it("scrolls the active row into view", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await press(palette.element, "ArrowDown");

    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("leaves Home and End to the field, to move the caret", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    expect(await press(palette.element, "Home")).toBe(true);
    expect(await press(palette.element, "End")).toBe(true);
    expect(activeTitle()).toBe("Alpha");
  });

  it("keeps the active row when rows arrive later, whatever place they take", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await press(palette.element, "ArrowDown");

    palette.commands = [command("aardvark", "Aardvark"), ...ALPHABET];
    palette.element.refresh();
    await settle(palette.element);

    expect(titles()).toEqual(["Aardvark", "Alpha", "Beta", "Gamma"]);
    expect(activeTitle()).toBe("Beta");
  });
});

describe("running a command", () => {
  it("closes, puts focus back and only then runs the command", async () => {
    const order: string[] = [];
    const run = vi.fn(() => {
      order.push(`run, focus on ${document.activeElement?.textContent}`);
    });
    const palette = await made([command("a", "Alpha", { run })]);
    const opener = await openFrom(palette);
    // In the capture phase, so it hears the event before the dialog's own listeners.
    document.addEventListener("close", () => order.push("close"), {
      capture: true,
      once: true,
    });

    await press(palette.element, "Enter");

    expect(order).toEqual(["close", "run, focus on Opener"]);
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(palette.element.isOpen).toBe(false);
  });

  it("runs the row that was clicked", async () => {
    const run = vi.fn();
    const palette = await made([
      command("a", "Alpha"),
      command("b", "Beta", { run }),
    ]);
    await openFrom(palette);

    fireEvent.click(options()[1] as HTMLElement);
    await settle(palette.element);

    expect(run).toHaveBeenCalledTimes(1);
    expect(dialog().hasAttribute("open")).toBe(false);
  });

  it("runs the command from the registry as it is when Enter is pressed, not as the list was drawn", async () => {
    const stale = vi.fn();
    const fresh = vi.fn();
    const palette = await made([command("a", "Alpha", { run: stale })]);
    await openFrom(palette);

    palette.commands = [command("a", "Alpha", { run: fresh })];
    await press(palette.element, "Enter");

    expect(stale).not.toHaveBeenCalled();
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it("does not run a command that has gone, and says so", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    // The row is still drawn: the list has not been refreshed since it went.
    palette.commands = [];
    fireEvent.click(options()[0] as HTMLElement);
    await settle(palette.element);

    expect(run).not.toHaveBeenCalled();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(status()).toBe("No results");
  });

  it("draws the list again when the row chosen has gone, so the row disappears", async () => {
    const palette = await made([command("a", "Alpha"), command("b", "Beta")]);
    await openFrom(palette);

    palette.commands = [command("b", "Beta")];
    fireEvent.click(options()[0] as HTMLElement);
    await settle(palette.element);

    expect(titles()).toEqual(["Beta"]);
    expect(activeTitle()).toBe("Beta");
    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("draws the list again when the row chosen cannot run now, so it shows why", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    palette.commands = [
      command("a", "Alpha", { run, unavailableReason: () => "Not now." }),
    ];
    fireEvent.click(options()[0] as HTMLElement);
    await settle(palette.element);

    expect(run).not.toHaveBeenCalled();
    expect(options()[0]?.getAttribute("aria-disabled")).toBe("true");
    expect(options()[0]?.textContent).toContain("Not now.");
    expect(status()).toBe("Not now.");
  });

  it("does nothing on Enter when no row is listed", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await type(palette.element, "zzz");

    await press(palette.element, "Enter");

    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("does not run a row that cannot run, and says why, politely, in the dialog", async () => {
    const run = vi.fn();
    const palette = await made([
      command("a", "Locate me", {
        run,
        unavailableReason: () => "Location is not available here.",
      }),
    ]);
    await openFrom(palette);

    const row = options()[0] as HTMLElement;
    expect(row.getAttribute("aria-disabled")).toBe("true");
    // The reason is part of the row's text, so a screen reader reads it once.
    expect(row.hasAttribute("aria-describedby")).toBe(false);
    expect(row.textContent).toContain("Location is not available here.");
    await press(palette.element, "Enter");

    expect(run).not.toHaveBeenCalled();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(status()).toBe("Location is not available here.");
    expect(dialog().contains(screen.getByTestId("live-region-polite"))).toBe(
      true,
    );
  });

  it("leaves the dialog's reading of a row's reason to the row, not the group", async () => {
    const palette = await made([
      command("a", "Open Layers"),
      command("b", "Locate me", { unavailableReason: () => "Not here." }),
    ]);
    await openFrom(palette);

    expect(options()[0]?.hasAttribute("aria-disabled")).toBe(false);
    expect(options()[0]?.hasAttribute("aria-describedby")).toBe(false);
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("boom");
      },
    ],
    ["rejects", () => Promise.reject(new Error("boom"))],
  ])(
    "opens again with the query kept and a message when a command %s",
    async (_, run) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const palette = await made([command("a", "Alpha", { run })]);
      await openFrom(palette);
      await type(palette.element, "alp");

      await press(palette.element, "Enter");
      await vi.waitFor(() => expect(dialog().hasAttribute("open")).toBe(true));
      await settle(palette.element);

      expect(input().value).toBe("alp");
      expect(titles()).toEqual(["Alpha"]);
      expect(screen.getByTestId("palette-failed").hasAttribute("hidden")).toBe(
        false,
      );
      expect(screen.getByTestId("palette-failed").textContent).toBe(
        "That command could not run.",
      );
      expect(status()).toBe("That command could not run.");
      expect(document.activeElement).toBe(input());
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({ message: "boom" }),
      );
    },
  );

  it("writes the failure into a live region that is already on the page, so it is spoken", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const palette = await made([
      command("a", "Alpha", {
        run: () => {
          throw new Error("boom");
        },
      }),
    ]);
    await openFrom(palette);
    // A region that is inserted already holding text is not read out, so the
    // text must arrive as a change to a region that is attached.
    const changed: Node[] = [];
    const watcher = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "childList") {
          changed.push(record.target);
        }
      }
    });
    watcher.observe(document.body, { childList: true, subtree: true });

    await press(palette.element, "Enter");
    await vi.waitFor(() => expect(dialog().hasAttribute("open")).toBe(true));
    await settle(palette.element);
    await vi.waitFor(() =>
      expect(status()).toBe("That command could not run."),
    );
    await Promise.resolve();
    watcher.disconnect();

    expect(changed).toContain(screen.getByTestId("live-region-polite"));
  });

  it("drops the failure message when the person types again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const palette = await made([
      command("a", "Alpha", {
        run: () => {
          throw new Error("boom");
        },
      }),
    ]);
    await openFrom(palette);
    await press(palette.element, "Enter");
    await vi.waitFor(() => expect(dialog().hasAttribute("open")).toBe(true));

    await type(palette.element, "al");

    expect(screen.getByTestId("palette-failed").hasAttribute("hidden")).toBe(
      true,
    );
  });

  it("leaves focus where a command that opens a surface put it", async () => {
    const surface = focusableButton();
    surface.textContent = "Surface";
    const palette = await made([
      command("a", "Open Surface", { run: () => surface.focus() }),
    ]);
    await openFrom(palette);

    await press(palette.element, "Enter");

    expect(document.activeElement).toBe(surface);
  });
});

describe("closing the dialog", () => {
  it("closes on Escape, and keeps the key from anything beneath", async () => {
    const beneath = vi.fn();
    document.addEventListener("keydown", beneath);
    const palette = await made(ALPHABET);
    const opener = await openFrom(palette);

    const notPrevented = await press(palette.element, "Escape");
    document.removeEventListener("keydown", beneath);

    expect(notPrevented).toBe(false);
    expect(beneath).not.toHaveBeenCalled();
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("closes on Escape from the Close button too", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    fireEvent.keyDown(screen.getByRole("button", { name: "Close" }), {
      key: "Escape",
    });

    expect(dialog().hasAttribute("open")).toBe(false);
  });

  it("closes from the Close button, a named control of the dialog", async () => {
    const palette = await made(ALPHABET);
    const opener = await openFrom(palette);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("closes when the scrim is pressed", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    fireEvent.click(screen.getByTestId("palette-backdrop"));

    expect(dialog().hasAttribute("open")).toBe(false);
  });

  it("puts focus on the map when the control it was opened from has gone", async () => {
    const palette = await made(ALPHABET);
    const opener = await openFrom(palette);
    opener.remove();

    await press(palette.element, "Escape");

    expect(palette.focusMap).toHaveBeenCalledTimes(1);
  });

  it("puts focus on the map when nothing had focus when it opened", async () => {
    const palette = await made(ALPHABET);
    palette.element.open();
    await settle(palette.element);

    await press(palette.element, "Escape");

    expect(palette.focusMap).toHaveBeenCalledTimes(1);
  });

  it("does not move focus to the map when focus went back to its opener", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await press(palette.element, "Escape");

    expect(palette.focusMap).not.toHaveBeenCalled();
  });

  it("closes when the page goes full screen", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      value: document.body,
    });

    document.dispatchEvent(new Event("fullscreenchange"));
    Reflect.deleteProperty(document, "fullscreenElement");

    expect(dialog().hasAttribute("open")).toBe(false);
  });

  it("stays open when full screen ends, and when it was never open", async () => {
    const palette = await made(ALPHABET);
    document.dispatchEvent(new Event("fullscreenchange"));
    await openFrom(palette);

    document.dispatchEvent(new Event("fullscreenchange"));

    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("forgets that it was open when it leaves the page", async () => {
    const palette = await made(ALPHABET);
    await openFrom(palette);

    palette.element.remove();

    expect(palette.element.isOpen).toBe(false);
  });

  describe("when the dialog's close event comes a task after it hides", () => {
    /**
     * Holds back the dialog's `close` event, as a browser delivers it a task
     * after the dialog hides, and returns a function that delivers it.
     */
    function holdBackClose(): () => void {
      const held: Event[] = [];
      dialog().addEventListener(
        "close",
        (event) => {
          event.stopImmediatePropagation();
          held.push(event);
        },
        { capture: true, once: true },
      );
      return () => {
        dialog().dispatchEvent(new Event("close"));
      };
    }

    it("is closed as soon as the dialog hides, and opens again at once", async () => {
      const palette = await made(ALPHABET);
      await openFrom(palette);
      holdBackClose();

      palette.element.close();
      expect(palette.element.isOpen).toBe(false);
      palette.element.open();

      expect(palette.element.isOpen).toBe(true);
      expect(dialog().hasAttribute("open")).toBe(true);
    });

    it("has put focus back already when the dialog hides, and does not move it again when the event comes", async () => {
      const palette = await made(ALPHABET);
      const opener = await openFrom(palette);
      const deliver = holdBackClose();

      await press(palette.element, "Escape");
      expect(document.activeElement).toBe(opener);
      const other = focusableButton();
      other.focus();
      deliver();

      expect(document.activeElement).toBe(other);
      expect(palette.focusMap).not.toHaveBeenCalled();
    });

    it("ignores that event once it has opened again, so the new opening stays whole", async () => {
      const palette = await made(ALPHABET);
      await openFrom(palette);
      await type(palette.element, "be");
      const deliver = holdBackClose();

      palette.element.close();
      palette.element.open();
      await settle(palette.element);
      await type(palette.element, "ga");
      deliver();
      await settle(palette.element);

      expect(palette.element.isOpen).toBe(true);
      expect(dialog().hasAttribute("open")).toBe(true);
      expect(input().value).toBe("ga");
      expect(document.activeElement).toBe(input());
    });

    it("starts the new opening with an empty field and the commands as they are now", async () => {
      const palette = await made(ALPHABET);
      await openFrom(palette);
      await type(palette.element, "be");
      holdBackClose();

      palette.element.close();
      palette.commands = [command("delta", "Delta")];
      palette.element.open();
      await settle(palette.element);

      expect(input().value).toBe("");
      expect(titles()).toEqual(["Delta"]);
    });

    it("opens again after Escape at once, and keeps that opening when the event comes", async () => {
      const palette = await made(ALPHABET);
      await openFrom(palette);
      const deliver = holdBackClose();

      await press(palette.element, "Escape");
      palette.element.open();
      await settle(palette.element);
      deliver();
      await settle(palette.element);

      expect(palette.element.isOpen).toBe(true);
      expect(document.activeElement).toBe(input());
    });

    it("still runs the command that was chosen when it opened again before the event", async () => {
      const run = vi.fn();
      const palette = await made([command("a", "Alpha", { run })]);
      await openFrom(palette);
      const deliver = holdBackClose();

      await press(palette.element, "Enter");
      palette.element.open();
      deliver();
      await settle(palette.element);

      expect(run).toHaveBeenCalledOnce();
      expect(palette.element.isOpen).toBe(true);
    });
  });

  it("does nothing when closed or refreshed while it is closed", async () => {
    const palette = await made(ALPHABET);

    palette.element.close();
    palette.element.refresh();
    await settle(palette.element);

    expect(options()).toHaveLength(0);
    expect(palette.element.isOpen).toBe(false);
  });
});

describe("an input method that is composing", () => {
  it("leaves Enter and Escape to it", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    expect(await press(palette.element, "Enter", { isComposing: true })).toBe(
      true,
    );
    expect(await press(palette.element, "Escape", { isComposing: true })).toBe(
      true,
    );

    expect(run).not.toHaveBeenCalled();
    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("treats Safari's key code 229 as composing, after its composition has ended", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    expect(await press(palette.element, "Enter", { keyCode: 229 })).toBe(true);

    expect(run).not.toHaveBeenCalled();
  });

  it("leaves the keys to it between the start and end of a composition", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    fireEvent.compositionStart(input());
    await press(palette.element, "Enter");
    expect(run).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input());
    await press(palette.element, "Enter");

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("ignores a key pressed outside the field, such as Enter on a row", async () => {
    const run = vi.fn();
    const palette = await made([command("a", "Alpha", { run })]);
    await openFrom(palette);

    fireEvent.keyDown(screen.getByRole("button", { name: "Close" }), {
      key: "ArrowDown",
    });

    expect(run).not.toHaveBeenCalled();
  });
});

describe("what the dialog announces", () => {
  it("holds the map's announcer from the opening to the close, and says an urgent message in its own assertive region", async () => {
    const palette = await made(ALPHABET);
    const release = vi.fn<() => void>();
    let urgent: (message: string) => void = () => {};
    palette.element.holdAnnouncer = vi.fn((sink) => {
      urgent = sink;
      return release;
    });

    await openFrom(palette);
    expect(palette.element.holdAnnouncer).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();

    urgent("Could not load");
    await settle(palette.element);
    expect(screen.getByTestId("live-region-assertive").textContent).toBe(
      "Could not load",
    );

    palette.element.close();
    await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
  });

  it("takes no hold when the modal cannot be shown", async () => {
    const palette = await made(ALPHABET);
    const hold = vi.fn(() => () => {});
    palette.element.holdAnnouncer = hold;
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(
      () => {
        throw new DOMException("not connected", "InvalidStateError");
      },
    );

    expect(() => palette.element.open()).toThrow();

    expect(hold).not.toHaveBeenCalled();
  });

  it("finishes forgetting the opening, and takes a fresh hold next time, when a release throws", async () => {
    const palette = await made(ALPHABET);
    let held = 0;
    palette.element.holdAnnouncer = () => {
      held += 1;
      const first = held === 1;
      return () => {
        if (first) {
          throw new Error("subscriber failed");
        }
      };
    };
    await openFrom(palette);
    await type(palette.element, "b");

    expect(() => palette.element.close()).toThrow("subscriber failed");
    await vi.waitFor(() => expect(dialog().hasAttribute("open")).toBe(false));
    await settle(palette.element);

    await openFrom(palette);
    expect(held).toBe(2);
    expect(input().value).toBe("");
  });

  it("lets the announcer go as soon as close() is called, so an urgent message goes to the map, not the hidden dialog", async () => {
    const palette = await made(ALPHABET);
    const release = vi.fn<() => void>();
    palette.element.holdAnnouncer = () => release;
    await openFrom(palette);
    // A browser fires `close` a task later: here it does not fire at all.
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute("open");
    });

    palette.element.close();

    expect(release).toHaveBeenCalledTimes(1);
  });

  it("releases and takes the hold again when a command fails and the dialog reopens", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const palette = await made([
      command("a", "Alpha", {
        run: () => Promise.reject(new Error("boom")),
      }),
    ]);
    const events: string[] = [];
    palette.element.holdAnnouncer = () => {
      events.push("hold");
      return () => events.push("release");
    };
    await openFrom(palette);

    await press(palette.element, "Enter");
    await vi.waitFor(() => expect(dialog().hasAttribute("open")).toBe(true));

    expect(events).toEqual(["hold", "release", "hold"]);
  });

  it("starts afresh when it opens straight after a close whose event has not come yet", async () => {
    const palette = await made(ALPHABET);
    const events: string[] = [];
    palette.element.holdAnnouncer = () => {
      events.push("hold");
      return () => events.push("release");
    };
    await openFrom(palette);

    palette.element.close();
    palette.element.open();
    await settle(palette.element);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(events).toEqual(["hold", "release", "hold"]);
    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("lets the announcer go when the element leaves the page while open", async () => {
    const palette = await made(ALPHABET);
    const release = vi.fn<() => void>();
    palette.element.holdAnnouncer = () => release;
    await openFrom(palette);

    palette.element.remove();

    expect(release).toHaveBeenCalledTimes(1);
  });

  it("says nothing for an opening, however long it waits, as nothing is typed", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS * 2);
    await settle(palette.element);

    expect(status()).toBe("");
    expect(screen.queryByTestId("palette-empty")).toBeNull();
  });

  it("says the count once the query has settled, and not before", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await type(palette.element, "b");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS - 1);
    expect(status()).toBe("");
    await vi.advanceTimersByTimeAsync(1);
    await settle(palette.element);

    expect(status()).toBe("1 result");
  });

  it("waits for the typing to stop, and says one count for the settled query", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await type(palette.element, "b");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS - 1);
    await type(palette.element, "be");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS - 1);
    expect(status()).toBe("");
    await vi.advanceTimersByTimeAsync(1);
    await settle(palette.element);

    expect(status()).toBe("1 result");
  });

  it("says No results for an empty list", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await type(palette.element, "zzz");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS);
    await settle(palette.element);

    expect(status()).toBe("No results");
  });

  it("empties its region when it closes, and says the count again when it reopens at once", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);
    await type(palette.element, "b");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS);
    await settle(palette.element);
    expect(status()).toBe("1 result");

    await press(palette.element, "Escape");
    await settle(palette.element);
    expect(status()).toBe("");

    await openFrom(palette);
    await type(palette.element, "b");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS);
    await settle(palette.element);
    expect(status()).toBe("1 result");
  });

  it("stops waiting to say the count when it leaves the page", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);
    const live = screen.getByTestId("live-region-polite");

    palette.element.remove();

    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS);
    expect(live.textContent).toBe("");
  });

  it("says nothing more once it is closed", async () => {
    vi.useFakeTimers();
    const palette = await made(ALPHABET);
    await openFrom(palette);

    await press(palette.element, "Escape");
    await vi.advanceTimersByTimeAsync(PALETTE_ANNOUNCE_DELAY_MS);
    await settle(palette.element);

    expect(status()).toBe("");
  });
});
