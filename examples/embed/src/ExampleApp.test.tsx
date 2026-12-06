// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { BASEMAPS } from "@mapcairn/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { ExampleApp } from "./ExampleApp";
import { EXAMPLE_THEMES } from "./exampleThemes";

const warn = vi.spyOn(console, "warn");

/** The most the first load of the interface, compiled as it is asked for, may take on a busy machine. */
const FIRST_LOAD_TIMEOUT_MS = 30_000;

// A map draws once the part of its interface that is fetched apart is in. Only
// the first load here is slow, so it is made once, outside any test's own limit.
beforeAll(async () => {
  render(<ExampleApp />);
  await screen.findByRole(
    "region",
    { name: "Map (Pine)" },
    { timeout: FIRST_LOAD_TIMEOUT_MS },
  );
  cleanup();
}, FIRST_LOAD_TIMEOUT_MS);

beforeEach(() => {
  warn.mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  warn.mockReset();
  document.documentElement.removeAttribute("data-theme");
});

/** Renders the page and returns queries over the first map's wrapper. */
function renderPine() {
  render(<ExampleApp />);
  return within(screen.getByTestId("map-pine"));
}

/**
 * Waits until every map has drawn its region. Each map draws on its own once
 * the part of its interface that is fetched apart is in, so a test that looks
 * at more than one map waits for all of them first.
 */
async function findEveryMap() {
  await Promise.all(
    EXAMPLE_THEMES.map((theme) =>
      screen.findByRole("region", { name: `Map (${theme.title})` }),
    ),
  );
}

/**
 * Types text into the first map's search box and waits for the pill to draw
 * its Search button as available, which it does a microtask after the input.
 */
async function typeSearch(pine: ReturnType<typeof renderPine>, text: string) {
  fireEvent.input(
    await pine.findByRole("combobox", { name: "Search places" }),
    {
      target: { value: text },
    },
  );
  await waitFor(() => {
    expect(
      pine
        .getByRole("button", { name: "Search" })
        .getAttribute("aria-disabled"),
    ).toBeNull();
  });
}

describe("ExampleApp", () => {
  it("shows two maps, each in a wrapper with its own theme class and its own ids", async () => {
    render(<ExampleApp />);
    await findEveryMap();

    const wrappers = EXAMPLE_THEMES.map((theme) =>
      screen.getByTestId(theme.className),
    );
    expect(wrappers.map((wrapper) => wrapper.className)).toEqual(
      EXAMPLE_THEMES.map((theme) => expect.stringContaining(theme.className)),
    );
    EXAMPLE_THEMES.forEach((theme, index) => {
      expect(
        wrappers[index]?.querySelector(`#${theme.className}`),
      ).not.toBeNull();
    });
    expect(document.querySelectorAll("[id='map-pine']")).toHaveLength(1);
  });

  it("names each map by its theme, so no two landmarks share a role and name, under one main", async () => {
    const { container } = render(<ExampleApp />);
    await findEveryMap();

    expect(screen.getAllByRole("main")).toHaveLength(1);
    for (const theme of EXAMPLE_THEMES) {
      const wrapper = within(screen.getByTestId(theme.className));
      expect(
        wrapper.getByRole("region", { name: `Map (${theme.title})` }),
      ).toBeTruthy();
      expect(
        wrapper.getByRole("region", { name: `Map tools (${theme.title})` }),
      ).toBeTruthy();
    }
    const landmarks = [
      ...container.querySelectorAll("section[aria-label], [role=search]"),
    ].map(
      (element) =>
        `${element.getAttribute("role") ?? "region"} ${element.getAttribute("aria-label")}`,
    );
    expect(new Set(landmarks).size).toBe(landmarks.length);
  });

  it("mounts the map region and its chrome from the SDK's entry points", async () => {
    const pine = renderPine();

    expect(
      await pine.findByRole("region", { name: "Map (Pine)" }),
    ).toBeTruthy();
    expect(
      await pine.findByRole("combobox", { name: "Search places" }),
    ).toBeTruthy();
    expect(pine.getByRole("button", { name: "Zoom in" })).toBeTruthy();
    expect(pine.getByRole("button", { name: "Map credits" })).toBeTruthy();
  });

  it("finds an invented place through the example's own search provider", async () => {
    const pine = renderPine();

    await typeSearch(pine, "Cairn");
    fireEvent.click(pine.getByRole("button", { name: "Search" }));

    // One place matches, so the search goes to it: no list, and the box names it.
    await waitFor(() => {
      expect(
        (
          pine.getByRole("combobox", {
            name: "Search places",
          }) as HTMLInputElement
        ).value,
      ).toMatch(/Cairn Hollow/);
    });
    expect(pine.queryByRole("option")).toBeNull();
  });

  it("says when its search finds nothing", async () => {
    const pine = renderPine();

    await typeSearch(pine, "Nowhere");
    fireEvent.click(pine.getByRole("button", { name: "Search" }));

    expect(await screen.findByText(/No results/)).toBeTruthy();
  });

  it("suggests places as the text is typed, from its own suggestion provider", async () => {
    const pine = renderPine();

    fireEvent.input(
      await pine.findByRole("combobox", { name: "Search places" }),
      { target: { value: "Ben" } },
    );

    expect(
      await pine.findByRole("option", { name: /Ben Placeholder/ }),
    ).toBeTruthy();
  });

  it("offers its own layer in Map options and loads it from the fake source", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Map options" }));
    const layers = await pine.findByRole("dialog", { name: /^Layers/ });
    fireEvent.click(within(layers).getByRole("switch", { name: /Cairns/ }));

    expect(await within(layers).findByText(/3 shown/)).toBeTruthy();
  });

  it("offers the layers its mapper made from the sample server's metadata, and loads one from the fake source", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Map options" }));
    const layers = await pine.findByRole("dialog", { name: /^Layers/ });
    fireEvent.click(
      await within(layers).findByRole("switch", { name: /Mountain huts/ }),
    );

    expect(await within(layers).findByText(/2 shown/)).toBeTruthy();
    expect(
      within(layers).getByRole("switch", { name: /Rainfall by glen/ }),
    ).toBeTruthy();
    expect(
      within(layers).getByRole("switch", { name: /Snow cover/ }),
    ).toBeTruthy();
  });

  it("leaves out the layer its mapper could not map, and logs the path of each problem", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Map options" }));
    const layers = await pine.findByRole("dialog", { name: /^Layers/ });
    await within(layers).findByRole("switch", { name: /Mountain huts/ });

    expect(
      within(layers).queryByRole("switch", { name: /Survey notes/ }),
    ).toBeNull();
    // happy-dom lays nothing out, so each element also warns that it has no height.
    const skipped = warn.mock.calls.filter(([line]) =>
      String(line).startsWith("Layer "),
    );
    expect(skipped).toEqual([
      [
        "Layer survey-notes was left out: source.fields.title: is required; card.title: {title} is not a field",
      ],
    ]);
  });

  it("offers the SDK's basemaps as plain swatches, because the SDK names no preview image", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Map options" }));
    const picker = await pine.findByRole("radiogroup", { name: "Basemap" });

    expect(within(picker).getAllByRole("radio")).toHaveLength(BASEMAPS.length);
    expect(picker.querySelectorAll("img")).toHaveLength(0);
    expect(within(picker).getByTestId("basemap-swatch-bright")).toBeTruthy();
  });

  describe("WebMCP", () => {
    const tools = new Map<string, () => Promise<unknown>>();

    beforeEach(() => {
      tools.clear();
      Object.defineProperty(document, "modelContext", {
        configurable: true,
        value: {
          registerTool: async (tool: {
            name: string;
            execute: () => Promise<unknown> | unknown;
          }) => {
            tools.set(tool.name, async () => tool.execute());
          },
        },
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, "modelContext");
    });

    it("registers a tool that turns the layer on, once the map has drawn", async () => {
      const pine = renderPine();
      await waitFor(() => expect(tools.has("show-cairns-map-pine")).toBe(true));
      await pine.findByRole("button", { name: "Map options" });

      const said = await act(() => tools.get("show-cairns-map-pine")?.());

      expect(said).toEqual({
        content: [{ type: "text", text: "The Cairns layer is on." }],
      });
      fireEvent.click(pine.getByRole("button", { name: "Map options" }));
      const layers = await pine.findByRole("dialog", { name: /^Layers/ });
      expect(await within(layers).findByText(/3 shown/)).toBeTruthy();
    });

    it("says so, and turns nothing on, while the map has not drawn", async () => {
      renderPine();
      // At once, before the interface has had a turn to draw.
      expect(tools.has("show-cairns-map-pine")).toBe(true);

      const said = await tools.get("show-cairns-map-pine")?.();

      expect(said).toEqual({
        content: [{ type: "text", text: "The map has not drawn yet." }],
      });
    });
  });

  it("shows its own privacy note in Settings, with no provider of the reference site named", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Settings" }));
    const note = await pine.findByTestId("settings-privacy-note");

    expect(note.textContent).toBe(
      "This example runs on the SDK's scripted fakes. Search looks only at a short list of invented places held in the page, and nothing is sent to any service.",
    );
    expect(document.body.textContent).not.toMatch(/Nominatim/);
  });

  it("applies the theme chosen in Settings to the page", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Settings" }));
    fireEvent.click(await pine.findByRole("radio", { name: "Dark" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("draws the theme's default basemap until one is picked, then keeps the pick", async () => {
    const pine = renderPine();

    fireEvent.click(await pine.findByRole("button", { name: "Settings" }));
    fireEvent.click(await pine.findByRole("radio", { name: "Dark" }));
    fireEvent.click(pine.getByRole("button", { name: "Map options" }));
    const picker = await pine.findByRole("radiogroup", { name: "Basemap" });
    expect(
      (within(picker).getByRole("radio", { name: /Fiord/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);

    fireEvent.click(within(picker).getByRole("radio", { name: /Positron/ }));
    fireEvent.click(pine.getByRole("button", { name: "Settings" }));
    fireEvent.click(await pine.findByRole("radio", { name: "Light" }));
    fireEvent.click(pine.getByRole("button", { name: "Map options" }));
    expect(
      (
        within(
          await pine.findByRole("radiogroup", { name: "Basemap" }),
        ).getByRole("radio", {
          name: /Positron/,
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
  });
});
