// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  FakeMapHost,
  FakeMessageCatalogue,
  MapEngineError,
} from "@mapcairn/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testMapContext } from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { ExportSection, type ExportSectionProps } from "./ExportSection";

const polite = () => screen.getByTestId("live-region-polite").textContent;
const assertive = () => screen.getByTestId("live-region-assertive").textContent;

const DRAWING = {
  colour: "#1a73c8",
  halo: "#ffffff",
  marks: [{ kind: "dot" as const, position: { lat: 1, lng: 2 } }],
};

function setup(
  props: { mapless?: boolean; credits?: string; drawing?: typeof DRAWING } = {},
) {
  const adapter = new FakeMapAdapter();
  void adapter.mount(new FakeMapHost(), {
    basemap: FAKE_VECTOR_BASEMAP,
    reducedMotion: true,
    view: DEFAULT_FAKE_VIEW,
  });
  const services = createFakeServices();
  const view = render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider
          value={testMapContext({ adapter: props.mapless ? null : adapter })}
        >
          <ExportSection
            credits={props.credits ?? "© Example | MapLibre"}
            drawing={props.drawing}
          />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  return { adapter, services, ...view };
}

describe("ExportSection", () => {
  const clicks: { href: string; download: string }[] = [];

  beforeEach(() => {
    clicks.length = 0;
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:saved-image");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push({ href: this.href, download: this.download });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is a region named Save image with a button that says what it saves", () => {
    setup();
    expect(screen.getByRole("region", { name: "Save image" })).toBe(
      screen.getByTestId("sheet-section-export"),
    );
    expect(
      screen.getByRole("button", { name: "Save image" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("sheet-section-export")).toHaveTextContent("PNG");
  });

  it("asks the catalogue for the saved announcement, by key", async () => {
    const { services } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() =>
      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.imageSaved",
        params: {},
      }),
    );
  });

  it("asks the map for an image with the credits drawn in, and saves it as a file", async () => {
    const { adapter } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    expect(adapter.imageRequests).toEqual([
      { attribution: "© Example | MapLibre" },
    ]);
    expect(clicks[0]?.href).toBe("blob:saved-image");
    expect(clicks[0]?.download).toMatch(/^map-\d{4}-\d{2}-\d{2}\.png$/);
    await waitFor(() => expect(polite()).toBe("Map image saved."));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:saved-image");
  });

  it("puts drawn shapes into the image, because the engine does not hold them", async () => {
    const { adapter } = setup({ drawing: DRAWING });
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    expect(adapter.imageRequests).toEqual([
      { attribution: "© Example | MapLibre", drawing: DRAWING },
    ]);
  });

  it("works from the keyboard", async () => {
    setup();
    const button = screen.getByRole("button", { name: "Save image" });
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    await waitFor(() => expect(clicks).toHaveLength(1));
  });

  it("is busy while the image is made, and ignores a second press", async () => {
    const { adapter } = setup();
    let finish: (blob: Blob) => void = () => {};
    vi.spyOn(adapter, "toImage").mockReturnValue(
      new Promise<Blob>((resolve) => {
        finish = resolve;
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    expect(screen.getByRole("button", { name: "Save image" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    expect(adapter.toImage).toHaveBeenCalledTimes(1);
    finish(new Blob(["x"], { type: "image/png" }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Save image" }),
      ).not.toHaveAttribute("aria-busy", "true"),
    );
  });

  it("says so, assertively, when the image cannot be made, and can be tried again", async () => {
    const { adapter } = setup();
    adapter.failNextImage();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() =>
      expect(assertive()).toBe("The map image could not be saved. Try again."),
    );
    expect(screen.getByTestId("export-error")).toHaveTextContent(
      "could not be saved",
    );
    expect(clicks).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    expect(screen.queryByTestId("export-error")).toBeNull();
  });

  it("logs a failure, which the person is told about without its technical detail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { adapter } = setup();
    adapter.failNextImage();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    await waitFor(() => expect(log).toHaveBeenCalledTimes(1));
    expect(log.mock.calls[0]?.[1]).toBeInstanceOf(MapEngineError);
    expect(screen.getByTestId("export-error")).not.toHaveTextContent(
      "fake map",
    );
  });

  it("is disabled until the map has started", () => {
    setup({ mapless: true });
    expect(screen.getByRole("button", { name: "Save image" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});

describe("ExportSection hand-offs to its element", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderSection(
    props: Partial<ExportSectionProps> = {},
    options: { mapless?: boolean; messages?: FakeMessageCatalogue } = {},
  ) {
    const adapter = new FakeMapAdapter();
    void adapter.mount(new FakeMapHost(), {
      basemap: FAKE_VECTOR_BASEMAP,
      reducedMotion: true,
      view: DEFAULT_FAKE_VIEW,
    });
    const services = createFakeServices(
      options.messages ? { messages: options.messages } : {},
    );
    const wrap = (next: ExportSectionProps, mapless: boolean) => (
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <MapContext.Provider
            value={testMapContext({ adapter: mapless ? null : adapter })}
          >
            <ExportSection {...next} />
          </MapContext.Provider>
        </LiveRegionProvider>
      </ServicesProvider>
    );
    const view = render(wrap(props, options.mapless ?? false));
    return {
      adapter,
      ...view,
      rerenderWith: (next: ExportSectionProps, mapless = false) =>
        view.rerender(wrap(next, mapless)),
    };
  }

  it("follows the heading level it is given, and when it changes", () => {
    const { rerenderWith } = renderSection({ headingLevel: 4 });
    expect(
      screen.getByRole("heading", { name: "Save image", level: 4 }),
    ).toBeInTheDocument();

    rerenderWith({ headingLevel: 5 });

    expect(
      screen.getByRole("heading", { name: "Save image", level: 5 }),
    ).toBeInTheDocument();
  });

  it("speaks the catalogue's language", () => {
    renderSection(
      {},
      {
        messages: new FakeMessageCatalogue({
          overrides: {
            "panels.export.title": "Stoor beeld",
            "panels.export.save": "Stoor die beeld",
          },
        }),
      },
    );

    expect(
      screen.getByRole("region", { name: "Stoor beeld" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Stoor die beeld" }),
    ).toBeInTheDocument();
  });

  it("enables the button when a map arrives, and disables it when the map goes", () => {
    const { rerenderWith } = renderSection({}, { mapless: true });
    expect(screen.getByTestId("save-image-button")).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    rerenderWith({});
    expect(screen.getByTestId("save-image-button")).not.toHaveAttribute(
      "aria-disabled",
    );

    rerenderWith({}, true);
    expect(screen.getByTestId("save-image-button")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("saves nothing and says nothing when the button is pressed before the map has started", async () => {
    const created = vi.spyOn(URL, "createObjectURL");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    renderSection({}, { mapless: true });

    fireEvent.click(screen.getByTestId("save-image-button"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(created).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(polite()).toBe("");
    expect(assertive()).toBe("");
    expect(screen.queryByTestId("export-error")).toBeNull();
    expect(screen.getByTestId("save-image-button")).not.toHaveAttribute(
      "aria-busy",
    );
  });

  it("gives the sheet the heading to focus, as soon as the section is drawn", () => {
    const seen: (HTMLElement | null)[] = [];
    const headingRef = (drawn: HTMLHeadingElement | null) => {
      seen.push(drawn);
    };

    renderSection({ headingRef });

    const heading = screen.getByRole("heading", { name: "Save image" });
    expect(seen.at(-1)).toBe(heading);
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it("fills an object ref with the heading, hands over the new one when the level changes, and clears it when it goes", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { rerenderWith, unmount } = renderSection({
      headingRef,
      headingLevel: 3,
    });
    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Save image", level: 3 }),
    );

    rerenderWith({ headingRef, headingLevel: 4 });
    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Save image", level: 4 }),
    );

    unmount();
    expect(headingRef.current).toBeNull();
  });

  it("does not call a callback ref again when the section re-renders with the same props", () => {
    const headingRef = vi.fn();
    const { rerenderWith } = renderSection({ headingRef });
    expect(headingRef).toHaveBeenCalledTimes(1);

    rerenderWith({ headingRef });
    rerenderWith({ headingRef });

    expect(headingRef).toHaveBeenCalledTimes(1);
  });

  it("does not draw the element again when it re-renders with equal inputs", () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.export : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const { rerenderWith } = renderSection({ credits: "© A" });
    const drawn = drawing.mock.calls.length;

    rerenderWith({ credits: "© A" });
    rerenderWith({ credits: "© A" });

    expect(drawing.mock.calls.length).toBe(drawn);
    rerenderWith({ headingLevel: 4 });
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
    const { rerenderWith } = renderSection({ headingRef });

    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByTestId("save-image-button")).toBeNull();
    expect(seen.at(-1)).toBeNull();

    state.mockRestore();
    rerenderWith({ headingRef });

    expect(
      screen.getByRole("region", { name: "Save image" }),
    ).toBeInTheDocument();
    expect(seen.at(-1)).toBe(
      screen.getByRole("heading", { name: "Save image" }),
    );
  });
});

describe("ExportSection message catalogue", () => {
  it("asks for its words by key", () => {
    const { services } = setup();
    expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "panels.export.title",
        "panels.export.description",
        "panels.export.save",
      ]),
    );
  });

  it("asks for the error text by key once saving has failed", async () => {
    const { adapter, services } = setup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(adapter, "toImage").mockRejectedValue(new Error("no"));
    fireEvent.click(screen.getByTestId("save-image-button"));
    await waitFor(() => {
      expect(screen.getByTestId("export-error")).toBeInTheDocument();
    });
    expect(services.fakes.messages.calls).toContainEqual({
      key: "panels.export.error",
      params: {},
    });
  });
});
