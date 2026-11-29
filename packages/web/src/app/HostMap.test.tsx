// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { BUILT_IN_BASEMAP_CATALOGUE, createFakeServices } from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HostProvider, useHostMessageStore } from "../host/HostProvider";
import { basemapChoices } from "../webmcp/useMapModelContextTools";
import { HostMap } from "./HostMap";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_REGION_ID,
  MAP_TOOLS,
  MAP_TOUR,
  PRIVACY_HREF,
  START_VIEW,
} from "./mapElementContent";

const reload = vi.hoisted(() => vi.fn());
/** Whether the stand-in element holds its map region as soon as it is in the page. */
const alreadyDrawn = vi.hoisted(() => ({ value: false }));
vi.mock("./ErrorPage", () => ({ useReloadPage: () => reload }));

const registered = vi.hoisted(
  () => [] as { name: string; execute: (input: unknown) => unknown }[],
);
vi.mock("../webmcp/modelContext", () => ({
  registerModelContextTool: vi.fn(),
  useModelContextTool: (tool: {
    name: string;
    execute: (input: unknown) => unknown;
  }) => {
    registered.push(tool);
  },
}));

/**
 * A stand-in for the element that the host defines: it keeps what the page
 * sets on it and has the container the host draws its brand into, which is all
 * the host reads. The real element is covered in `packages/map` and by the
 * browser tests.
 */
vi.mock("@mapcairn/map", async (importOriginal) => {
  const original = await importOriginal<object>();
  return {
    ...original,
    defineMapCairnElement: () => {
      if (customElements.get("mapcairn-map") !== undefined) {
        return;
      }
      customElements.define(
        "mapcairn-map",
        class extends HTMLElement {
          readonly brand = document.createElement("div");
          connectedCallback() {
            if (alreadyDrawn.value) {
              const region = document.createElement("section");
              region.setAttribute("data-map-host", "");
              this.append(region);
            }
          }
          // Declared, because React sets an object only on a property the element has.
          services: unknown;
          messageStore: unknown;
          notes: unknown;
          privacyHref: unknown;
          about: unknown;
          creditsLink: unknown;
          engineNotice: unknown;
          tour: unknown;
          chooseBasemap = vi.fn();
          showResult = vi.fn();
          showMeasurement = vi.fn();
        },
      );
    },
  };
});

function renderMap() {
  const services = createFakeServices();
  const view = render(
    <HostProvider services={services}>
      <HostMap />
    </HostProvider>,
  );
  const element = view.container.querySelector(
    "mapcairn-map",
  ) as unknown as MapCairnMapElement & {
    chooseBasemap: ReturnType<typeof vi.fn>;
    showResult: ReturnType<typeof vi.fn>;
  };
  return { ...view, services, element };
}

/** Puts the map region in the element, as the element does once it draws. */
async function draw(element: HTMLElement) {
  await act(async () => {
    const region = document.createElement("section");
    region.setAttribute("data-map-host", "");
    element.append(region);
  });
}

beforeEach(() => {
  registered.length = 0;
});
afterEach(() => {
  reload.mockClear();
  alreadyDrawn.value = false;
  document.documentElement.removeAttribute("dir");
});

describe("the playground's map element", () => {
  it("is given the services, the region id, the landmark, the tools and the starting view", () => {
    const { element, services } = renderMap();

    expect(element.services).toBe(services);
    expect(element.getAttribute("region-id")).toBe(MAP_REGION_ID);
    expect(element.hasAttribute("main-landmark")).toBe(true);
    expect(element.getAttribute("tools")).toBe(MAP_TOOLS);
    expect(element.getAttribute("latitude")).toBe(String(START_VIEW.latitude));
    expect(element.getAttribute("longitude")).toBe(
      String(START_VIEW.longitude),
    );
    expect(element.getAttribute("zoom")).toBe(String(START_VIEW.zoom));
  });

  it("reads the language from the message store the host's own pages read, so a retry in the map is the page's too", () => {
    let hostStore: unknown;
    function Probe() {
      hostStore = useHostMessageStore();
      return null;
    }
    const view = render(
      <HostProvider services={createFakeServices()}>
        <Probe />
        <HostMap />
      </HostProvider>,
    );
    const element = view.container.querySelector(
      "mapcairn-map",
    ) as unknown as MapCairnMapElement;

    expect(hostStore).toBeDefined();
    expect(element.messageStore).toBe(hostStore);
  });

  it("is given the page's reading direction, which it follows, so the element writes none of its own", async () => {
    document.documentElement.dir = "rtl";
    const { element } = renderMap();
    expect(element.getAttribute("dir")).toBe("rtl");

    await act(async () => {
      document.documentElement.dir = "ltr";
    });

    expect(element.getAttribute("dir")).toBe("ltr");
    document.documentElement.removeAttribute("dir");
  });

  it("is given the host's words, links and tour as data", () => {
    const { element } = renderMap();

    expect(element.notes).toBe(MAP_NOTES);
    expect(element.privacyHref).toBe(PRIVACY_HREF);
    expect(element.about).toBe(MAP_ABOUT);
    expect(element.creditsLink).toBe(MAP_CREDITS_LINK);
    expect(element.engineNotice).toBe(MAP_ENGINE_NOTICE);
    expect(element.tour).toBe(MAP_TOUR);
  });

  it("draws the brand into the element's container", () => {
    const { element } = renderMap();

    expect(element.brand.querySelector('[data-testid="brand-mark"]')).not.toBe(
      null,
    );
    expect(element.brand.textContent).toContain("MapCairn");
  });

  it("reloads the page when the notice's button is pressed, and not before", async () => {
    const { element } = renderMap();
    expect(reload).not.toHaveBeenCalled();

    await act(async () => {
      element.dispatchEvent(
        new CustomEvent("mapcairn-notice-action", {
          detail: { notice: "engine" },
          cancelable: true,
        }),
      );
    });

    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("the placeholder over the map element", () => {
  it("stays until the element holds its map region, then goes", async () => {
    const { element } = renderMap();
    expect(screen.getByTestId("map-placeholder")).toBeInTheDocument();

    await draw(element);

    expect(screen.queryByTestId("map-placeholder")).toBeNull();
  });

  it("goes at once, with no warning from the renderer, when the element already holds its region", () => {
    alreadyDrawn.value = true;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    renderMap();

    expect(screen.queryByTestId("map-placeholder")).toBeNull();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe("the WebMCP tools over the element", () => {
  function tool(name: string) {
    const found = registered.filter((entry) => entry.name === name).at(-1);
    expect(found, name).toBeDefined();
    return found as { execute: (input: unknown) => Promise<unknown> };
  }

  it("register the five tools of the map", () => {
    renderMap();

    expect(new Set(registered.map((entry) => entry.name))).toEqual(
      new Set([
        "search-map-location",
        "set-map-basemap",
        "set-app-theme",
        "measure-distance",
        "measure-area",
      ]),
    );
  });

  it("choose the basemap through the element, which saves the choice", async () => {
    const { element } = renderMap();
    const [id = ""] = basemapChoices(BUILT_IN_BASEMAP_CATALOGUE);

    await tool("set-map-basemap").execute({ basemap: id });

    expect(element.chooseBasemap).toHaveBeenCalledWith(id);
  });

  it("set the theme in the settings", async () => {
    const { services } = renderMap();

    await tool("set-app-theme").execute({ theme: "dark" });

    expect(services.settings.get().theme).toBe("dark");
  });

  it("show a search result through the element, extent and all", async () => {
    const { element, services } = renderMap();
    const result = {
      id: "western-cape",
      label: "Western Cape",
      centre: { lat: -33.2, lng: 20.6 },
      bounds: { south: -34.8, west: 17.9, north: -30.3, east: 23.3 },
    };
    services.fakes.search.setResults("Western Cape", [result]);

    await tool("search-map-location").execute({ query: "Western Cape" });

    expect(element.showResult).toHaveBeenCalledWith(result);
  });
});
