// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeDevicePreferences,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import type { HeadingLevel } from "../Section";
import {
  type HelpAbout,
  HelpSection,
  type HelpSectionProps,
} from "./HelpSection";

/*
 * What Help draws is in `HelpSectionElement.test.ts`, and which topics it has
 * and their words are in `helpContent.test.ts`. These cases cover what the
 * React part hands the element, and what it hands back to the sheet.
 */

function renderHelp(
  props: HelpSectionProps = {},
  options: { finePointer?: boolean; messages?: FakeMessageCatalogue } = {},
) {
  const services = createFakeServices({
    preferences: new FakeDevicePreferences({
      finePointer: options.finePointer ?? true,
    }),
    ...(options.messages ? { messages: options.messages } : {}),
  });
  const wrap = (next: HelpSectionProps) => (
    <ServicesProvider services={services}>
      <HelpSection {...next} />
    </ServicesProvider>
  );
  const view = render(wrap(props));
  return {
    ...view,
    rerenderWith: (next: HelpSectionProps) => view.rerender(wrap(next)),
  };
}

const about: HelpAbout = {
  heading: "About this map",
  text: "Open source, released under a licence.",
  link: { href: "https://example.org/source", label: "Read the source" },
};

describe("HelpSection", () => {
  it("is a region named Help with an h3 and subheadings at h4", () => {
    renderHelp();

    expect(screen.getByRole("region", { name: "Help" })).toBe(
      screen.getByTestId("sheet-section-help"),
    );
    expect(
      screen.getByRole("heading", { name: "Help", level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Keyboard", level: 4 }),
    ).toBeInTheDocument();
  });

  it("follows the heading level it is given, and when it changes", () => {
    const { rerenderWith } = renderHelp({ headingLevel: 4 });
    expect(
      screen.getByRole("heading", { name: "Help", level: 4 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Keyboard", level: 5 }),
    ).toBeInTheDocument();

    rerenderWith({ headingLevel: 5 as HeadingLevel });

    expect(
      screen.getByRole("heading", { name: "Help", level: 5 }),
    ).toBeInTheDocument();
  });

  it("shows the keyboard topics for a fine pointer and none on a touch screen", () => {
    const fine = renderHelp();
    expect(screen.getByTestId("help-keyboard")).toBeInTheDocument();
    expect(screen.getByTestId("help-drawing")).toBeInTheDocument();
    fine.unmount();

    renderHelp({}, { finePointer: false });

    expect(screen.queryByTestId("help-keyboard")).toBeNull();
    expect(screen.queryByTestId("help-drawing")).toBeNull();
    expect(screen.queryByRole("term")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Accessibility" }),
    ).toBeInTheDocument();
  });

  it("leaves Search out when the map has no search box", () => {
    renderHelp({ hasSearch: false });

    expect(screen.queryByTestId("help-search")).toBeNull();
    expect(screen.queryByText(/UTM/)).toBeNull();
    expect(screen.getByTestId("help-keyboard")).toBeInTheDocument();
  });

  it("leaves out the shortcut lines the map does not honour", () => {
    renderHelp({ shortcuts: { pin: false, identify: false, drawing: false } });

    const terms = within(screen.getByTestId("help-keyboard"))
      .getAllByRole("term")
      .map((term) => term.textContent);
    expect(terms).not.toContain("P");
    expect(terms).not.toContain("I");
    expect(screen.queryByTestId("help-drawing")).toBeNull();
  });

  it("offers the tour only with a way to start it, and starts it on a click", () => {
    const { rerenderWith } = renderHelp();
    expect(screen.queryByRole("button")).toBeNull();
    const onStartTour = vi.fn();

    rerenderWith({ onStartTour });
    screen.getByRole("button", { name: "Take the tour" }).click();

    expect(onStartTour).toHaveBeenCalledOnce();
  });

  it("calls the latest tour callback after a rerender", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerenderWith } = renderHelp({ onStartTour: first });

    rerenderWith({ onStartTour: second });
    screen.getByRole("button", { name: "Take the tour" }).click();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it("draws the host's About block and takes it away again", () => {
    const { rerenderWith } = renderHelp({ about });
    expect(
      within(screen.getByTestId("help-about")).getByRole("link", {
        name: "Read the source (opens in a new tab)",
      }),
    ).toHaveAttribute("href", about.link.href);

    rerenderWith({});

    expect(screen.queryByTestId("help-about")).toBeNull();
  });

  it("speaks the catalogue's language", () => {
    renderHelp(
      {},
      {
        messages: new FakeMessageCatalogue({
          overrides: {
            "panels.help.title": "Hulp",
            "keyHelp.keys.arrowKeys": "Pyltoetse",
            "keyHelp.map.pan": "Skuif die kaart",
          },
        }),
      },
    );

    expect(screen.getByRole("region", { name: "Hulp" })).toBeInTheDocument();
    const keyboard = within(screen.getByTestId("help-keyboard"));
    expect(keyboard.getByText("Pyltoetse")).toBeInTheDocument();
    expect(keyboard.getByText("Skuif die kaart")).toBeInTheDocument();
  });

  it("gives the sheet the heading to focus, as soon as the section is drawn", () => {
    const seen: (HTMLElement | null)[] = [];
    const headingRef = (drawn: HTMLHeadingElement | null) => {
      seen.push(drawn);
    };

    renderHelp({ headingRef });

    const heading = screen.getByRole("heading", { name: "Help", level: 3 });
    expect(seen.at(-1)).toBe(heading);
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("does not call a callback ref again when the section re-renders with the same props", () => {
    const headingRef = vi.fn();
    const { rerenderWith } = renderHelp({ headingRef });
    expect(headingRef).toHaveBeenCalledTimes(1);

    rerenderWith({ headingRef });
    rerenderWith({ headingRef });

    expect(headingRef).toHaveBeenCalledTimes(1);
  });

  it("does not draw the element again when it re-renders with equal inputs", () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.help : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const { rerenderWith } = renderHelp({ shortcuts: { pin: false } });
    const drawn = drawing.mock.calls.length;

    rerenderWith({ shortcuts: { pin: false } });
    rerenderWith({ shortcuts: { pin: false } });

    expect(drawing.mock.calls.length).toBe(drawn);
    rerenderWith({ shortcuts: { pin: true } });
    expect(drawing.mock.calls.length).toBeGreaterThan(drawn);
    drawing.mockRestore();
  });

  it("fills an object ref with the heading", () => {
    const headingRef = createRef<HTMLHeadingElement>();

    renderHelp({ headingRef });

    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Help", level: 3 }),
    );
  });

  it("hands over the new heading when its level changes", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { rerenderWith } = renderHelp({ headingRef, headingLevel: 3 });

    rerenderWith({ headingRef, headingLevel: 4 });

    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Help", level: 4 }),
    );
  });

  it("draws nothing until the private elements have arrived, then draws", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const seen: (HTMLElement | null)[] = [];
    const headingRef = (drawn: HTMLHeadingElement | null) => {
      seen.push(drawn);
    };
    const { container, rerenderWith } = renderHelp({ headingRef });

    expect(container).toBeEmptyDOMElement();
    expect(seen.at(-1)).toBeNull();

    state.mockRestore();
    rerenderWith({ headingRef });

    expect(screen.getByRole("region", { name: "Help" })).toBeInTheDocument();
    expect(seen.at(-1)).toBe(screen.getByRole("heading", { name: "Help" }));
  });

  it("clears the heading ref when it goes", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { unmount } = renderHelp({ headingRef });

    unmount();

    expect(headingRef.current).toBeNull();
  });
});
