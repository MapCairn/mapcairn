// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeClipboard,
  FakeSearchProvider,
} from "@mapcairn/core";
import { screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SheetTakeover } from "../../chrome/Sheet/sheetBody";
import {
  ENGLISH_MESSAGES,
  mountElement,
  unmountElements,
} from "../../elementTestUtils";
import { alert, layersStates } from "../../layers/layersTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { mirroredInRtl } from "../../ui/Icon/Icon.css";
import type { PinInputs } from "../PinSection/pinBinding";
import {
  defineSheetTakeover,
  type SheetTakeoverElement,
} from "./SheetTakeoverElement";

const tags = definePrivateElements();
const layersState = layersStates(() => vi.fn());

afterEach(unmountElements);

function pinInputs(search = new FakeSearchProvider()) {
  return {
    pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
    dropPin: vi.fn(),
    showPin: vi.fn(),
    search,
    clipboard: new FakeClipboard(),
    canCopy: true,
    canLookUp: true,
  } satisfies PinInputs;
}

const ofPin = (pin: PinInputs = pinInputs()): SheetTakeover => ({
  key: "pin",
  title: "Dropped pin",
  back: undefined,
  pin,
});

function ofCard(focusPending = false) {
  const layers = layersState([], { selected: alert, focusPending });
  const takeover: SheetTakeover = {
    key: "card",
    title: "Alert A",
    back: undefined,
    found: {
      layers,
      online: true,
      formatters: createFormatterRegistry(),
      geometry: {
        layout: "sheet",
        viewport: { width: 400, height: 800 },
        panelEdge: null,
      },
      showTurnOffAll: true,
      map: null,
      saver: undefined as never,
    },
  };
  return { layers, takeover };
}

async function mount(takeover: SheetTakeover | null) {
  const element = document.createElement(
    defineSheetTakeover(),
  ) as SheetTakeoverElement;
  element.labelledBy = "panel-title";
  element.messages = ENGLISH_MESSAGES;
  element.takeover = takeover;
  await mountElement(element);
  return element;
}

async function show(
  element: SheetTakeoverElement,
  takeover: SheetTakeover,
): Promise<void> {
  element.takeover = takeover;
  await element.updateComplete;
}

const lookUp = () => screen.getByTestId("pin-lookup").click();

/** A search provider whose lookups never answer, keeping their signals. */
function slowSearch() {
  const search = new FakeSearchProvider();
  const signals: (AbortSignal | undefined)[] = [];
  vi.spyOn(search, "reverse").mockImplementation((_point, options) => {
    signals.push(options?.signal);
    return new Promise(() => {});
  });
  return { search, signals };
}

describe("the sheet takeover element", () => {
  it("is defined once, under a numbered name", () => {
    expect(defineSheetTakeover()).toBe(defineSheetTakeover());
    expect(definePrivateElements().sheetTakeover).toBe(tags.sheetTakeover);
    expect(tags.sheetTakeover).toMatch(/^mapcairn-sheet-takeover-\d+$/);
  });

  it("draws nothing until it has something to show", async () => {
    const element = await mount(null);

    expect(element.children).toHaveLength(0);
  });

  it("draws the way back first, with an arrow that flips in right-to-left text, and only where there is one", async () => {
    const press = vi.fn();
    const element = await mount({
      ...ofPin(),
      back: { label: "Back to list", press },
    });

    const back = screen.getByRole("button", { name: "Back to list" });
    expect(back).toBe(screen.getByTestId("sheet-back"));
    expect(screen.getByTestId("sheet-takeover").firstElementChild).toBe(back);
    expect(back.querySelector("svg")?.getAttribute("class")).toContain(
      mirroredInRtl,
    );
    back.click();
    expect(press).toHaveBeenCalledOnce();

    await show(element, ofPin());
    expect(screen.queryByTestId("sheet-back")).toBeNull();
  });

  it("draws what the layers found, or the pin's card, named by the panel's title", async () => {
    const element = await mount(ofCard().takeover);
    expect(screen.getByTestId("feature-card")).toHaveAttribute(
      "aria-labelledby",
      "panel-title",
    );

    await show(element, ofPin());
    expect(screen.queryByTestId("feature-card")).toBeNull();
    expect(screen.getByTestId("pin-card")).toHaveAttribute(
      "aria-labelledby",
      "panel-title",
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("answers a tap once what it found has drawn, with the focus it is given", async () => {
    const { layers, takeover } = ofCard(true);
    const element = await mount(takeover);
    const focus = vi.fn();

    element.arrive(focus);

    await vi.waitFor(() => expect(focus).toHaveBeenCalledOnce());
    expect(layers.consumeFocus).toHaveBeenCalledOnce();
  });

  it("leaves a tap unanswered once it has left the page, so its card is not lost", async () => {
    const { layers, takeover } = ofCard(true);
    const element = await mount(takeover);
    const focus = vi.fn();

    element.arrive(focus);
    element.remove();
    await element.updateComplete;
    await element.updateComplete;

    expect(focus).not.toHaveBeenCalled();
    expect(layers.consumeFocus).not.toHaveBeenCalled();
  });

  it("drops a lookup in flight when the pin's card gives way, and when the element leaves the page", async () => {
    const { search, signals } = slowSearch();
    const element = await mount(ofPin(pinInputs(search)));

    lookUp();
    await show(element, ofCard().takeover);
    await show(element, ofPin(pinInputs(search)));
    lookUp();
    element.remove();

    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
  });

  it("puts the card back to not looked up when the search provider changes", async () => {
    const { search, signals } = slowSearch();
    const pin = pinInputs(search);
    const element = await mount(ofPin(pin));
    lookUp();

    await show(element, ofPin({ ...pin, search: new FakeSearchProvider() }));

    expect(signals[0]?.aborted).toBe(true);
    expect(screen.queryByTestId("pin-address-loading")).toBeNull();
  });

  it("draws again when the lookup's own state changes", async () => {
    const { search } = slowSearch();
    await mount(ofPin(pinInputs(search)));

    lookUp();

    await vi.waitFor(() =>
      expect(screen.getByTestId("pin-address-loading")).toBeInTheDocument(),
    );
  });

  it("follows the host's lookup note when it changes", async () => {
    const pin = pinInputs();
    const noted = (lookupNote: string) =>
      ofPin({ ...pin, pin: { ...pin.pin, lookupNote } });
    const element = await mount(noted("First note."));

    await show(element, noted("Second note."));

    expect(screen.getByTestId("pin-lookup-note")).toHaveTextContent(
      "Second note.",
    );
  });
});
