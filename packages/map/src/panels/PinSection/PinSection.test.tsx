// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type LatLng,
  type SearchResult,
  type Services,
} from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services/ServicesProvider";
import { StandInsContext } from "../../services/standIns";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import {
  type PinCardHandle,
  PinSection,
  type PinSectionProps,
} from "./PinSection";

const POSITION: LatLng = { lat: -26.2041, lng: 28.0473 };
const MOVED: LatLng = { lat: -33.9, lng: 18.4 };
const ADDRESS: SearchResult = {
  id: "a",
  label: "1 Main Street",
  secondaryLabel: "Johannesburg",
  centre: POSITION,
};
const DEFAULT_LOOKUP_NOTE = EN_GB_CATALOGUE["tools.pin.lookupNote"];

type Fakes = ReturnType<typeof createFakeServices>;

interface Options {
  readonly position?: LatLng | null;
  readonly onClear?: () => void;
  readonly lookupNote?: string;
  readonly onDropPin?: () => void;
  readonly headingLevel?: PinSectionProps["headingLevel"];
  readonly headingRef?: PinSectionProps["headingRef"];
  readonly cardRef?: PinSectionProps["cardRef"];
}

function tree(services: Fakes, options: Options = {}, standIns?: Set<string>) {
  const position = options.position === undefined ? POSITION : options.position;
  const section = (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <PinSection
          pin={
            position === null
              ? undefined
              : {
                  position,
                  onClear: options.onClear ?? vi.fn(),
                  lookupNote: options.lookupNote,
                }
          }
          onDropPin={options.onDropPin ?? vi.fn()}
          headingLevel={options.headingLevel}
          headingRef={options.headingRef}
          cardRef={options.cardRef}
        />
      </LiveRegionProvider>
    </ServicesProvider>
  );
  return standIns ? (
    <StandInsContext.Provider value={standIns as Set<keyof Services>}>
      {section}
    </StandInsContext.Provider>
  ) : (
    section
  );
}

function setup(options: Options = {}, services = createFakeServices()) {
  const view = render(tree(services, options));
  return {
    ...view,
    services,
    rerenderWith: (next: Options) =>
      view.rerender(tree(services, { ...options, ...next })),
  };
}

const polite = () => screen.getByTestId("live-region-polite").textContent;
const assertive = () => screen.getByTestId("live-region-assertive").textContent;

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

const lookupButton = () =>
  screen.getByRole("button", { name: "Look up address" });
const copyButton = () =>
  screen.getByRole("button", { name: "Copy coordinates" });
const clearButton = () => screen.getByRole("button", { name: "Clear pin" });
const press = async (button: HTMLElement) => {
  fireEvent.click(button);
  await flush();
};

describe("PinSection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("the section", () => {
    it("is a region named Pin with an h3", () => {
      setup({ position: null });
      expect(screen.getByRole("region", { name: "Pin" })).toBe(
        screen.getByTestId("sheet-section-pin"),
      );
      expect(
        screen.getByRole("heading", { name: "Pin", level: 3 }),
      ).toBeInTheDocument();
    });

    it("follows the heading level it is given", () => {
      setup({ position: null, headingLevel: 4 });
      expect(screen.getByRole("heading", { level: 4 })).toBeInTheDocument();
    });

    it("hands the heading to the sheet", () => {
      const headingRef = createRef<HTMLHeadingElement>();
      setup({ position: null, headingRef });
      expect(headingRef.current).toBe(
        screen.getByRole("heading", { name: "Pin" }),
      );
    });

    it("drops a pin from the button, with or without a pin on the map", () => {
      const onDropPin = vi.fn();
      const { rerenderWith } = setup({ position: null, onDropPin });
      fireEvent.click(screen.getByTestId("drop-pin-button"));
      expect(onDropPin).toHaveBeenCalledTimes(1);
      rerenderWith({ position: POSITION });
      fireEvent.click(
        screen.getByRole("button", { name: "Drop pin at map centre" }),
      );
      expect(onDropPin).toHaveBeenCalledTimes(2);
    });

    it("has no note and no card while there is no pin, and both when there is one", () => {
      const { rerenderWith } = setup({ position: null });
      expect(screen.queryByTestId("pin-note")).toBeNull();
      expect(screen.queryByTestId("pin-card")).toBeNull();
      rerenderWith({ position: POSITION });
      expect(screen.getByTestId("pin-note")).toHaveTextContent(
        "A pin is on the map.",
      );
      expect(screen.getByTestId("pin-card")).toBeInTheDocument();
      rerenderWith({ position: null });
      expect(screen.queryByTestId("pin-card")).toBeNull();
    });

    it("asks the catalogue for its words by key", () => {
      const messages = new FakeMessageCatalogue({
        language: "af",
        overrides: {
          "panels.pin.title": "Speld",
          "tools.pin.heading": "Gelaatde speld",
          "tools.pin.lookUp": "Soek adres",
          "tools.pin.lookupNote":
            "Stuur die speld se posisie na die adresdiens.",
        },
      });
      setup({}, createFakeServices({ messages }));
      expect(screen.getByRole("heading", { name: "Speld" })).toBeTruthy();
      expect(
        screen.getByRole("heading", { name: "Gelaatde speld" }),
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: "Soek adres" })).toBeTruthy();
      expect(screen.getByTestId("pin-lookup-note")).toHaveTextContent(
        "Stuur die speld se posisie na die adresdiens.",
      );
      expect(messages.calls.map((call) => call.key)).toEqual(
        expect.arrayContaining([
          "panels.pin.title",
          "panels.pin.drop",
          "panels.pin.note",
          "tools.pin.heading",
          "tools.pin.lookUp",
          "tools.pin.copy",
          "tools.pin.clear",
          "tools.pin.lookupNote",
        ]),
      );
    });

    it("does not draw the element again when it re-renders with equal inputs", () => {
      const loaded = privateElements.state();
      const tag = loaded.status === "ready" ? loaded.value.pin : "";
      const prototype = customElements.get(tag)?.prototype as {
        render: () => unknown;
      };
      const drawing = vi.spyOn(prototype, "render");
      const { rerenderWith } = setup();
      const drawn = drawing.mock.calls.length;

      rerenderWith({ position: { ...POSITION } });
      rerenderWith({ position: { ...POSITION } });

      expect(drawing.mock.calls.length).toBe(drawn);
      rerenderWith({ position: MOVED });
      expect(drawing.mock.calls.length).toBeGreaterThan(drawn);
      drawing.mockRestore();
    });

    it("draws nothing until the private elements have arrived, then draws", () => {
      const state = vi
        .spyOn(privateElements, "state")
        .mockReturnValue({ status: "loading" });
      const seen: (HTMLElement | null)[] = [];
      const headingRef = (drawn: HTMLHeadingElement | null) => {
        seen.push(drawn);
      };
      const { rerenderWith } = setup({ headingRef });

      expect(screen.queryByRole("region")).toBeNull();
      expect(screen.queryByTestId("drop-pin-button")).toBeNull();
      expect(seen.at(-1)).toBeNull();

      state.mockRestore();
      rerenderWith({ headingRef });

      expect(screen.getByRole("region", { name: "Pin" })).toBeInTheDocument();
      expect(seen.at(-1)).toBe(screen.getByRole("heading", { name: "Pin" }));
    });

    it("has no inline styles", () => {
      const { container } = setup();
      expect(container.querySelectorAll("[style]")).toHaveLength(0);
    });
  });

  describe("clearing and focus", () => {
    it("moves focus to the section's heading, then clears the pin", () => {
      const seen: (Element | null)[] = [];
      setup({ onClear: () => seen.push(document.activeElement) });
      clearButton().focus();
      fireEvent.click(clearButton());
      expect(seen).toEqual([screen.getByRole("heading", { name: "Pin" })]);
    });

    it("moves focus to the card's heading when the sheet asks, and does nothing without a pin", () => {
      const cardRef = createRef<PinCardHandle>();
      const { rerenderWith } = setup({ position: null, cardRef });
      expect(() => cardRef.current?.focusCard()).not.toThrow();
      expect(document.body).toHaveFocus();
      rerenderWith({ position: POSITION });
      act(() => cardRef.current?.focusCard());
      expect(
        screen.getByRole("heading", { name: "Dropped pin" }),
      ).toHaveFocus();
    });
  });

  describe("the coordinates", () => {
    it("shows the pin's coordinates and the new ones after it moves", () => {
      const { rerenderWith } = setup();
      expect(screen.getByTestId("pin-coordinates")).toHaveTextContent(
        "-26.20410, 28.04730",
      );
      rerenderWith({ position: MOVED });
      expect(screen.getByTestId("pin-coordinates")).toHaveTextContent(
        "-33.90000, 18.40000",
      );
    });
  });

  describe("copying", () => {
    it("copies the formatted coordinates and says so inline and aloud", async () => {
      const { services } = setup();
      await press(copyButton());
      expect(services.fakes.clipboard.written).toEqual(["-26.20410, 28.04730"]);
      expect(screen.getByTestId("pin-copy-feedback")).toHaveTextContent(
        "Copied",
      );
      expect(polite()).toBe("Coordinates copied");
    });

    it("asks the catalogue for what was said, by key", async () => {
      const { services } = setup();
      await press(copyButton());
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.copied",
        params: {},
      });
    });

    it("says it could not copy, inline and aloud, when the clipboard refuses", async () => {
      const { services } = setup();
      services.fakes.clipboard.failWith("denied");
      await press(copyButton());
      expect(screen.getByTestId("pin-copy-feedback")).toHaveTextContent(
        "Could not copy",
      );
      expect(assertive()).toBe(
        "Could not copy. Select the coordinates and copy them manually.",
      );
    });

    it("forgets the feedback when the pin moves", async () => {
      const { rerenderWith } = setup();
      await press(copyButton());
      expect(screen.getByTestId("pin-copy-feedback")).toBeTruthy();
      rerenderWith({ position: MOVED });
      await flush();
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
    });

    it("forgets the feedback when the pin is cleared and dropped again at the same place", async () => {
      const { rerenderWith } = setup();
      await press(copyButton());
      rerenderWith({ position: null });
      rerenderWith({ position: POSITION });
      await flush();
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
    });

    function slowClipboard() {
      const services = createFakeServices();
      let finish: (value: { ok: true }) => void = () => undefined;
      services.clipboard.writeText = () =>
        new Promise((resolve) => {
          finish = resolve;
        });
      return { services, finish: () => finish({ ok: true }) };
    }

    it("ignores a copy that finishes after the pin moved", async () => {
      const { services, finish } = slowClipboard();
      const { rerenderWith } = setup({}, services);
      fireEvent.click(copyButton());
      rerenderWith({ position: MOVED });
      await act(async () => finish());
      expect(screen.queryByTestId("pin-copy-feedback")).toBeNull();
      expect(polite()).toBe("");
    });

    it("ignores a copy that finishes after the pin was cleared", async () => {
      const { services, finish } = slowClipboard();
      const { rerenderWith } = setup({}, services);
      fireEvent.click(copyButton());
      rerenderWith({ position: null });
      await act(async () => finish());
      expect(polite()).toBe("");
    });

    it("ignores a copy that finishes after the section left the page", async () => {
      const { services, finish } = slowClipboard();
      const { unmount } = setup({}, services);
      fireEvent.click(copyButton());
      unmount();
      await act(async () => finish());
      expect(document.body.textContent).not.toContain("Coordinates copied");
    });
  });

  describe("the address lookup", () => {
    it("makes no lookup call when the card opens", async () => {
      const { services } = setup();
      await flush();
      expect(services.fakes.search.reverseCalls).toHaveLength(0);
      expect(screen.queryByTestId("pin-address")).toBeNull();
    });

    it("says what is sent and to whom, and describes the button with it", () => {
      setup();
      const note = screen.getByTestId("pin-lookup-note");
      expect(note.textContent).toBe(DEFAULT_LOOKUP_NOTE);
      expect(DEFAULT_LOOKUP_NOTE).not.toMatch(/Nominatim|OpenStreetMap/);
      expect(DEFAULT_LOOKUP_NOTE).toMatch(/about 11 m/);
      expect(lookupButton()).toHaveAccessibleDescription(
        note.textContent ?? "",
      );
    });

    it("shows the host's wording instead, and describes the button with it", () => {
      setup({ lookupNote: "Sends the pin's position to Example Geocoder." });
      const note = screen.getByTestId("pin-lookup-note");
      expect(note.textContent).toBe(
        "Sends the pin's position to Example Geocoder.",
      );
      expect(screen.queryByText(DEFAULT_LOOKUP_NOTE)).toBeNull();
      expect(lookupButton().getAttribute("aria-describedby")).toBe(note.id);
      expect(lookupButton()).toHaveAccessibleDescription(
        "Sends the pin's position to Example Geocoder.",
      );
    });

    it("shows nothing under the button when the host passes an empty note, instead of the default", () => {
      setup({ lookupNote: "" });
      expect(screen.getByTestId("pin-lookup-note")).toBeEmptyDOMElement();
    });

    it("asks the provider once, with the position rounded to four decimals and a signal", async () => {
      const services = createFakeServices();
      render(tree(services, { position: { lat: -26.204137, lng: 28.047349 } }));
      await press(lookupButton());
      expect(services.fakes.search.reverseCalls).toHaveLength(1);
      const [call] = services.fakes.search.reverseCalls;
      expect(call?.position).toEqual({ lat: -26.2041, lng: 28.0473 });
      expect(call?.options?.signal).toBeInstanceOf(AbortSignal);
    });

    it("is busy while the lookup is pending, and ignores a second press", async () => {
      const services = createFakeServices();
      services.fakes.search.holdNext();
      render(tree(services));
      await press(lookupButton());
      expect(lookupButton().getAttribute("aria-busy")).toBe("true");
      expect(screen.getByTestId("pin-address-loading")).toHaveTextContent(
        "Looking up the address",
      );
      fireEvent.click(lookupButton());
      expect(services.fakes.search.reverseCalls).toHaveLength(1);
      expect(screen.queryByTestId("pin-address")).toBeNull();
    });

    it("shows the label and secondary label when found, in place of the button and the note", async () => {
      const services = createFakeServices();
      services.fakes.search.setReverseResult(ADDRESS);
      render(tree(services));
      await press(lookupButton());
      expect(screen.getByTestId("pin-address")).toHaveTextContent(
        "1 Main Street, Johannesburg",
      );
      expect(screen.queryByTestId("pin-address-loading")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Look up address" }),
      ).toBeNull();
      expect(screen.queryByTestId("pin-lookup-note")).toBeNull();
    });

    it("says No address found here. when there is none", async () => {
      setup();
      await press(lookupButton());
      expect(screen.getByTestId("pin-address")).toHaveTextContent(
        "No address found here.",
      );
    });

    it("moves focus to the result when the button it replaces had focus, without announcing", async () => {
      const services = createFakeServices();
      services.fakes.search.setReverseResult(ADDRESS);
      render(tree(services));
      act(() => lookupButton().focus());
      await press(lookupButton());
      expect(screen.getByTestId("pin-address")).toHaveFocus();
      expect(polite()).toBe("");
    });

    it("announces the address instead when focus has gone elsewhere", async () => {
      const services = createFakeServices();
      const held = services.fakes.search.holdNext();
      render(tree(services));
      await press(lookupButton());
      act(() => clearButton().focus());
      await act(async () => held.resolve([ADDRESS]));
      expect(clearButton()).toHaveFocus();
      expect(polite()).toBe("Address found: 1 Main Street, Johannesburg");
    });

    it("announces that there is no address when focus has gone elsewhere", async () => {
      const services = createFakeServices();
      const held = services.fakes.search.holdNext();
      render(tree(services));
      await press(lookupButton());
      act(() => clearButton().focus());
      await act(async () => held.resolve([]));
      expect(clearButton()).toHaveFocus();
      expect(polite()).toBe("No address found here");
    });

    it("shows a clear error and says so assertively when the lookup fails", async () => {
      const services = createFakeServices();
      services.fakes.search.failWith("offline");
      render(tree(services));
      await press(lookupButton());
      const message =
        "Could not look up the address. Check your connection and try again.";
      expect(screen.getByTestId("pin-address-error")).toHaveTextContent(
        message,
      );
      expect(assertive()).toBe(message);
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(screen.getByTestId("pin-lookup-note")).toBeTruthy();
    });

    it("retries from the error with Try again, using the same rounded position", async () => {
      const services = createFakeServices();
      services.fakes.search.failWith("failed");
      render(tree(services, { position: { lat: -26.204137, lng: 28.047349 } }));
      await press(lookupButton());
      services.fakes.search.clearFailure();
      services.fakes.search.setReverseResult(ADDRESS);
      await press(screen.getByRole("button", { name: "Try again" }));
      expect(services.fakes.search.reverseCalls).toHaveLength(2);
      expect(services.fakes.search.reverseCalls[1]?.position).toEqual({
        lat: -26.2041,
        lng: 28.0473,
      });
      expect(screen.getByTestId("pin-address")).toHaveTextContent(
        "1 Main Street, Johannesburg",
      );
      expect(screen.queryByTestId("pin-address-error")).toBeNull();
    });

    it("resets to not looked up when the pin moves, and aborts the lookup in flight", async () => {
      const services = createFakeServices();
      services.fakes.search.holdNext();
      const { rerender } = render(tree(services));
      await press(lookupButton());
      const signal = services.fakes.search.reverseCalls[0]?.options?.signal;
      rerender(tree(services, { position: MOVED }));
      await flush();
      expect(signal?.aborted).toBe(true);
      expect(lookupButton().getAttribute("aria-busy")).toBeNull();
      expect(screen.queryByTestId("pin-address-loading")).toBeNull();
      expect(services.fakes.search.reverseCalls).toHaveLength(1);
    });

    it("never shows a late answer for the old position", async () => {
      const services = createFakeServices();
      const first = services.fakes.search.holdNext();
      const { rerender } = render(tree(services));
      await press(lookupButton());
      rerender(tree(services, { position: MOVED }));
      await act(async () => first.resolve([{ ...ADDRESS, label: "Old" }]));
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(polite()).toBe("");
    });

    it("forgets a found address when the pin moves, and looks up nothing until asked", async () => {
      const services = createFakeServices();
      services.fakes.search.setReverseResult(ADDRESS);
      const { rerender } = render(tree(services));
      await press(lookupButton());
      expect(screen.getByTestId("pin-address")).toBeTruthy();
      rerender(tree(services, { position: MOVED }));
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(lookupButton()).toBeTruthy();
      await flush();
      expect(services.fakes.search.reverseCalls).toHaveLength(1);
    });

    it("forgets an address and an error when the pin is cleared and dropped again at the same place", async () => {
      const services = createFakeServices();
      services.fakes.search.setReverseResult(ADDRESS);
      const { rerender } = render(tree(services));
      await press(lookupButton());
      expect(screen.getByTestId("pin-address")).toBeTruthy();
      rerender(tree(services, { position: null }));
      rerender(tree(services, { position: POSITION }));
      await flush();
      expect(screen.queryByTestId("pin-address")).toBeNull();
      expect(lookupButton()).toBeTruthy();
    });

    it("aborts the lookup when the pin is cleared, and says nothing of a late answer", async () => {
      const services = createFakeServices();
      const held = services.fakes.search.holdNext();
      const { rerender } = render(tree(services));
      await press(lookupButton());
      const signal = services.fakes.search.reverseCalls[0]?.options?.signal;
      rerender(tree(services, { position: null }));
      await flush();
      expect(signal?.aborted).toBe(true);
      await act(async () => held.resolve([ADDRESS]));
      expect(polite()).toBe("");
    });

    it("aborts the lookup on unmount", async () => {
      const services = createFakeServices();
      services.fakes.search.holdNext();
      const view = render(tree(services));
      await press(lookupButton());
      const signal = services.fakes.search.reverseCalls[0]?.options?.signal;
      view.unmount();
      expect(signal?.aborted).toBe(true);
    });
  });

  describe("over ports that only stand in", () => {
    function standIn(...ports: readonly string[]) {
      render(tree(createFakeServices(), {}, new Set(ports)));
    }

    it("offers no Copy when the clipboard only stands in", () => {
      standIn("clipboard");
      expect(screen.queryByTestId("pin-copy")).toBeNull();
      expect(screen.getByTestId("pin-lookup")).toBeTruthy();
      expect(screen.getByTestId("pin-clear")).toBeTruthy();
    });

    it("offers no lookup, and no note about it, when the search only stands in", () => {
      standIn("search");
      expect(screen.queryByTestId("pin-lookup")).toBeNull();
      expect(screen.queryByTestId("pin-lookup-note")).toBeNull();
      expect(screen.getByTestId("pin-copy")).toBeTruthy();
      expect(screen.getByTestId("pin-coordinates")).toHaveTextContent(
        "-26.20410, 28.04730",
      );
    });
  });
});
