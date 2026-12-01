// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeDevicePreferences,
  FakeLayerCatalogue,
  type LayerDefinition,
  MemorySettingsStore,
  SAMPLE_FEED_LAYER,
} from "@mapcairn/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, useEffect, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDataLayers } from "../../layers";
import { privateElements } from "../../lit/privateElements";
import {
  actAndDraw as act,
  drawElementsWithEvents,
  drawPendingElements,
} from "../../reactElementTestHarness";
import { ServicesProvider } from "../../services";
import { useDraw } from "../../tools/DrawToolbar";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import {
  ShapesContent,
  SheetContent,
  type SheetContentProps,
} from "./SheetContent";
import type { PinCardHandle } from "./SheetFrame";

drawElementsWithEvents();

const PIN = { position: { lat: -26.2, lng: 28.04 }, onClear: vi.fn() };

interface Options {
  readonly props?: Partial<SheetContentProps>;
  readonly layers?: LayerDefinition[];
  readonly reducedMotion?: boolean;
  readonly theme?: "system" | "light" | "dark";
}

/** The sheet content with the data layers the services register. */
function WithLayers(props: SheetContentProps) {
  const layers = useDataLayers();
  return <SheetContent {...props} layers={layers} />;
}

function tree(
  services: ReturnType<typeof createFakeServices>,
  props: SheetContentProps,
) {
  return (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <h2>Map options</h2>
        <WithLayers {...props} />
      </LiveRegionProvider>
    </ServicesProvider>
  );
}

function renderContent({
  props,
  layers = [],
  reducedMotion = false,
  theme = "light",
}: Options = {}) {
  const onBasemapChange = vi.fn();
  const onDropPin = vi.fn();
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(layers),
    settings: new MemorySettingsStore({ initial: { theme } }),
    preferences: new FakeDevicePreferences({ reducedMotion }),
  });
  const base: SheetContentProps = {
    basemapId: "liberty",
    onBasemapChange,
    onDropPin,
    ...props,
  };
  const view = render(tree(services, base));
  // The Layers section composes its buttons, drawn a microtask after it.
  drawPendingElements();
  return {
    ...view,
    onBasemapChange,
    onDropPin,
    update: (next: Partial<SheetContentProps>) => {
      view.rerender(tree(services, { ...base, ...next }));
      drawPendingElements();
    },
  };
}

describe("SheetContent structure", () => {
  const sectionHeadings = () =>
    within(screen.getByTestId("sheet-content"))
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);

  it("lists Basemap, Pin and Save image in order when there are no layers", () => {
    renderContent();
    expect(sectionHeadings()).toEqual(["Basemap", "Pin", "Save image"]);
    expect(screen.queryByRole("heading", { name: "Layers" })).toBeNull();
  });

  it("adds Layers between Pin and Save image when the host has layers", () => {
    renderContent({ layers: [SAMPLE_FEED_LAYER] });
    expect(sectionHeadings()).toEqual([
      "Basemap",
      "Pin",
      "Layers",
      "Save image",
    ]);
  });

  it("offers Turn off all layers in the Layers section, and leaves it out when the host says so", () => {
    const { unmount } = renderContent({ layers: [SAMPLE_FEED_LAYER] });
    expect(
      screen.getByRole("button", { name: /^Turn off all layers/ }),
    ).toBeInTheDocument();
    unmount();
    renderContent({
      props: { showTurnOffAll: false },
      layers: [SAMPLE_FEED_LAYER],
    });
    expect(screen.queryByRole("button", { name: /^Turn off/ })).toBeNull();
  });

  it("passes the host's own intro to the Layers section, in place of the open-data text", () => {
    renderContent({
      props: { intro: "Layers your organisation has shared with you." },
      layers: [SAMPLE_FEED_LAYER],
    });
    const section = screen.getByRole("region", { name: "Layers" });
    expect(section).toHaveTextContent(
      "Layers your organisation has shared with you.",
    );
    expect(section).not.toHaveTextContent("public providers");
  });

  it("shows only Settings and Help for the settings and help sections", () => {
    for (const section of ["settings", "help"] as const) {
      const { unmount } = renderContent({
        props: { section },
        layers: [SAMPLE_FEED_LAYER],
      });
      expect(sectionHeadings()).toEqual(["Settings", "Help"]);
      unmount();
    }
  });

  it("shows no Settings or Help for any other section", () => {
    for (const section of ["basemap", "pin", "layers", "shapes"] as const) {
      const { unmount } = renderContent({
        props: { section },
        layers: [SAMPLE_FEED_LAYER],
      });
      expect(sectionHeadings()).not.toContain("Settings");
      expect(sectionHeadings()).not.toContain("Help");
      expect(sectionHeadings()).toContain("Basemap");
      unmount();
    }
  });

  it("swaps the groups when the section moves between them", async () => {
    const { update } = renderContent({ props: { section: "basemap" } });
    update({ section: "settings" });
    await act(async () => {});
    expect(sectionHeadings()).toEqual(["Settings", "Help"]);
    expect(screen.getByRole("heading", { name: "Settings" })).toHaveFocus();
    update({ section: "basemap" });
    await act(async () => {});
    expect(sectionHeadings()).toEqual(["Basemap", "Pin", "Save image"]);
    expect(screen.getByRole("heading", { name: "Basemap" })).toHaveFocus();
  });

  it("keeps one content element as the groups swap, with every id still its own", async () => {
    const { update, container } = renderContent({
      props: { section: "basemap" },
    });
    const host = screen.getByTestId("sheet-content").parentElement;
    for (const section of ["settings", "basemap"] as const) {
      update({ section });
      await act(async () => {});
      expect(screen.getByTestId("sheet-content").parentElement).toBe(host);
      const ids = [...container.querySelectorAll("[id]")].map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("focuses the card of a pin asked for as the content leaves Settings", async () => {
    const pinCardRef = createRef<PinCardHandle>();
    const { update } = renderContent({
      props: { section: "settings", pinCardRef },
    });
    await act(async () => {});
    update({ section: "pin", pin: PIN });
    await act(async () => pinCardRef.current?.focusCard());
    expect(screen.getByTestId("pin-card-heading")).toHaveFocus();
  });

  it("keeps the section headings at h3, with subheadings no deeper than h4", () => {
    // Help has h4 subheadings; the options sections have none.
    const deepest = { basemap: 3, help: 4 } as const;
    for (const section of ["basemap", "help"] as const) {
      const { unmount } = renderContent({ props: { section } });
      const levels = within(screen.getByTestId("sheet-content"))
        .getAllByRole("heading")
        .map((heading) => Number(heading.tagName.slice(1)));
      expect(Math.min(...levels)).toBe(3);
      expect(Math.max(...levels)).toBe(deepest[section]);
      unmount();
    }
  });

  it("makes each section a named region", () => {
    const { unmount } = renderContent({ layers: [SAMPLE_FEED_LAYER] });
    for (const name of ["Basemap", "Pin", "Layers", "Save image"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    unmount();
    renderContent({ props: { section: "settings" } });
    for (const name of ["Settings", "Help"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
  });
});

describe("SheetContent basemap", () => {
  it("passes the stored basemap to the picker", () => {
    renderContent({ props: { basemapId: "osm" } });
    expect(screen.getByRole("radio", { name: "Streets" })).toBeChecked();
  });

  it("reports a chosen basemap", () => {
    const { onBasemapChange } = renderContent();
    fireEvent.click(screen.getByRole("radio", { name: "Streets" }));
    expect(onBasemapChange).toHaveBeenCalledWith("osm");
  });

  it("keeps the chosen basemap in a dark theme, with no switch to match the map to the theme", () => {
    renderContent({ props: { basemapId: "liberty" }, theme: "dark" });
    expect(screen.getByRole("radio", { name: "Liberty" })).toBeChecked();
    expect(screen.queryByRole("switch", { name: /match the map/i })).toBeNull();
  });

  it("shows the retired auto choice as Bright in either theme", () => {
    for (const theme of ["light", "dark"] as const) {
      const { unmount } = renderContent({
        props: { basemapId: "auto" },
        theme,
      });
      expect(screen.getByRole("radio", { name: "Bright" })).toBeChecked();
      unmount();
    }
  });
});

describe("SheetContent pin, settings and help", () => {
  it("wires the pin button and note", () => {
    const { onDropPin, update } = renderContent();
    fireEvent.click(
      screen.getByRole("button", { name: "Drop pin at map centre" }),
    );
    expect(onDropPin).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("A pin is on the map.")).toBeNull();
    update({ pin: PIN });
    expect(screen.getByText("A pin is on the map.")).toBeInTheDocument();
  });

  it("renders the pin card inside the Pin section", () => {
    renderContent({ props: { pin: PIN } });
    expect(
      within(screen.getByRole("region", { name: "Pin" })).getByTestId(
        "pin-card",
      ),
    ).toBeInTheDocument();
  });

  it("passes the privacy address to Settings", () => {
    renderContent({
      props: { section: "settings", privacyHref: "/af/privacy" },
    });
    expect(
      screen.getByRole("link", { name: "Read the privacy policy" }),
    ).toHaveAttribute("href", "/af/privacy");
  });

  it("passes a hidden privacy link to Settings", () => {
    renderContent({
      props: { section: "settings", privacyHref: "", privacyNote: null },
    });
    expect(
      screen.queryByRole("link", { name: "Read the privacy policy" }),
    ).toBeNull();
  });

  it("passes hasSearch to Help", () => {
    renderContent({ props: { section: "help", hasSearch: false } });
    expect(screen.queryByTestId("help-search")).toBeNull();
  });

  it("passes shortcuts to Help", () => {
    renderContent({
      props: {
        section: "help",
        shortcuts: { pin: false, identify: false, drawing: false },
      },
    });
    expect(screen.queryByTestId("help-drawing")).toBeNull();
    expect(
      within(screen.getByTestId("help-keyboard"))
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).not.toEqual(expect.arrayContaining(["P"]));
  });

  it("passes the host's privacy note to Settings", () => {
    renderContent({
      props: { section: "settings", privacyNote: "Host privacy note." },
    });
    expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
      "Host privacy note.",
    );
  });

  it("uses /privacy when none is given", () => {
    renderContent({ props: { section: "settings" } });
    expect(
      screen.getByRole("link", { name: "Read the privacy policy" }),
    ).toHaveAttribute("href", "/privacy");
  });

  it("lists the rotation shortcuts in Help", () => {
    renderContent({ props: { section: "help" } });
    expect(screen.getByText("Rotate the map")).toBeInTheDocument();
  });

  it("passes the host's About block to Help", () => {
    renderContent({
      props: {
        section: "help",
        about: {
          heading: "About this map",
          text: "Open source.",
          link: {
            href: "https://example.org/source",
            label: "Read the source",
          },
        },
      },
    });
    expect(
      within(screen.getByTestId("help-about")).getByRole("link", {
        name: /Read the source/,
      }),
    ).toHaveAttribute("href", "https://example.org/source");
  });

  it("shows no About block when the host passes none", () => {
    renderContent({ props: { section: "help" } });
    expect(screen.queryByTestId("help-about")).toBeNull();
  });
});

describe("SheetContent section focus", () => {
  let scrollIntoView: ReturnType<typeof vi.fn>;
  const original = Element.prototype.scrollIntoView;

  beforeEach(() => {
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView as never;
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  const heading = (name: string) =>
    screen.getByRole("heading", { name, level: 3 });
  /** The content moves focus once all it composes has drawn. */
  const settle = () => act(async () => {});

  it("does nothing without a section", async () => {
    renderContent();
    await settle();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("focuses and scrolls to the section it opens on", async () => {
    renderContent({ props: { section: "settings" } });
    await settle();
    expect(heading("Settings")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(heading("Settings"));
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "start",
      behavior: "smooth",
    });
  });

  it("scrolls without animation under reduced motion", async () => {
    renderContent({ props: { section: "help" }, reducedMotion: true });
    await settle();
    expect(heading("Help")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "start",
      behavior: "auto",
    });
  });

  it("moves to a new section when the prop changes", async () => {
    const { update } = renderContent({ props: { section: "basemap" } });
    await settle();
    expect(heading("Basemap")).toHaveFocus();
    update({ section: "pin" });
    await settle();
    expect(heading("Pin")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(scrollIntoView.mock.contexts[1]).toBe(heading("Pin"));
  });

  it("does not steal focus again on a re-render with the same section", async () => {
    const { update } = renderContent({ props: { section: "help" } });
    await settle();
    (document.activeElement as HTMLElement).blur();
    update({ pin: PIN });
    await settle();
    expect(document.body).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("focuses the Layers heading when layers exist", async () => {
    renderContent({
      props: { section: "layers" },
      layers: [SAMPLE_FEED_LAYER],
    });
    await settle();
    expect(heading("Layers")).toHaveFocus();
  });

  it("does nothing for the Layers section when there are no layers", async () => {
    renderContent({ props: { section: "layers" } });
    await settle();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("moves focus off a section and back to none without error", async () => {
    const { update } = renderContent({ props: { section: "pin" } });
    await settle();
    update({ section: undefined });
    await settle();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("leaves focus with a parent that focuses its title as the content opens", async () => {
    function Sheet() {
      const title = useRef<HTMLHeadingElement>(null);
      useEffect(() => {
        title.current?.focus();
      }, []);
      return (
        <>
          <h2 ref={title} tabIndex={-1}>
            Sheet title
          </h2>
          <SheetContent
            section="settings"
            basemapId="liberty"
            onBasemapChange={vi.fn()}
            onDropPin={vi.fn()}
          />
        </>
      );
    }
    render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <Sheet />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    await settle();

    expect(screen.getByRole("heading", { name: "Sheet title" })).toHaveFocus();
    expect(scrollIntoView.mock.contexts[0]).toBe(heading("Settings"));
  });

  it("does not move to a section it opened on while the elements were loading, once they arrive", async () => {
    const loading = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { update } = renderContent({ props: { section: "settings" } });
    const title = screen.getByRole("heading", { name: "Map options" });
    title.tabIndex = -1;
    title.focus();

    loading.mockRestore();
    update({ section: "settings" });
    await settle();

    expect(heading("Settings")).not.toHaveFocus();
    expect(title).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("hands the parent a way to focus the pin's card", async () => {
    const pinCardRef = createRef<PinCardHandle>();
    renderContent({ props: { pin: PIN, pinCardRef } });

    await act(async () => pinCardRef.current?.focusCard());

    expect(screen.getByTestId("pin-card-heading")).toHaveFocus();
  });
});

describe("the content of a map whose only part is the drawing", () => {
  function Drawing() {
    const draw = useDraw({
      units: "metric",
      active: true,
      getAdapter: () => null,
    });
    return <ShapesContent draw={draw} />;
  }

  it("is the Shapes section alone, in the sheet's content", () => {
    render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <Drawing />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    drawPendingElements();

    const content = within(screen.getByTestId("sheet-content"));
    expect(
      content
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Shapes"]);
  });
});

describe("SheetContent message catalogue", () => {
  it("asks for the Basemap section title by key", () => {
    const services = createFakeServices();
    render(
      tree(services, {
        basemapId: "liberty",
        onBasemapChange: vi.fn(),
        onDropPin: vi.fn(),
      }),
    );
    expect(services.fakes.messages.calls).toContainEqual({
      key: "panels.basemap.title",
      params: {},
    });
  });
});
