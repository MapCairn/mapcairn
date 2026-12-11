// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_REGION_ID,
  MAP_TOOLS,
  PRIVACY_HREF,
  START_VIEW,
} from "../app/mapElementContent";
import { PSEUDO_CATALOGUE, PSEUDO_TAG } from "../testing/pseudoLocale";
import { basemapChoices } from "../webmcp/mapModelContextTools";
import { startMapPage } from "./startMapPage";

/** What the page the server writes holds, as far as the script reads it. */
const PAGE = `
  <a href="#map" data-skip-link data-message="ui.skipToMap">Skip to map</a>
  <header><p data-message="host.map.summary">summary</p></header>
  <div data-map-stage>
    <main id="map" data-map-placeholder data-testid="map-placeholder"></main>
    <template data-brand-template><svg data-testid="brand-mark"></svg><span>MapCairn</span></template>
  </div>`;

/** Whether the stand-in element holds its map region as soon as it is in the page. */
const alreadyDrawn = { value: false };

/**
 * A stand-in for the element: it keeps what the page sets on it and has the
 * container the host draws its brand into, which is all the host reads. The
 * real element is covered in `packages/map` and by the browser tests.
 */
class StandIn extends HTMLElement {
  readonly brand = document.createElement("div");
  services: unknown;
  messageStore: unknown;
  notes: unknown;
  privacyHref: unknown;
  about: unknown;
  creditsLink: unknown;
  engineNotice: unknown;
  chooseBasemap = vi.fn();
  registerCommands = vi.fn(() => () => undefined);
  showResult = vi.fn();
  showMeasurement = vi.fn();
  connectedCallback() {
    if (alreadyDrawn.value) {
      draw(this);
    }
  }
}

if (customElements.get("mapcairn-map") === undefined) {
  customElements.define("mapcairn-map", StandIn);
}

/** Puts the map region in the element, as the element does once it draws. */
function draw(element: HTMLElement) {
  const region = document.createElement("section");
  region.setAttribute("data-map-host", "");
  element.append(region);
}

const registered: { name: string; execute: (input: unknown) => unknown }[] = [];

const LINKS = { goTo: vi.fn(), openTab: vi.fn() };

function start(services = createFakeServices()) {
  const reload = vi.fn();
  const installErrorReporting = vi.fn(() => () => undefined);
  const defineElement = vi.fn();
  startMapPage({
    document,
    createServices: () => services,
    defineElement,
    installErrorReporting,
    reload,
    links: LINKS,
  });
  const element = document.querySelector(
    "mapcairn-map",
  ) as unknown as MapCairnMapElement & {
    chooseBasemap: ReturnType<typeof vi.fn>;
    registerCommands: ReturnType<typeof vi.fn>;
    showResult: ReturnType<typeof vi.fn>;
  };
  return { services, reload, installErrorReporting, defineElement, element };
}

beforeEach(() => {
  document.body.innerHTML = PAGE;
  registered.length = 0;
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: {
      registerTool: (tool: (typeof registered)[number]) => {
        registered.push(tool);
        return Promise.resolve();
      },
    },
  });
});

afterEach(() => {
  document.body.innerHTML = "";
  alreadyDrawn.value = false;
  Reflect.deleteProperty(document, "modelContext");
  document.documentElement.removeAttribute("dir");
  document.documentElement.removeAttribute("lang");
  document.title = "";
});

describe("the playground's script", () => {
  it("installs error reporting before it builds the services, so a failure building them is reported", () => {
    const order: string[] = [];
    const failure = new Error("services failed");

    expect(() =>
      startMapPage({
        document,
        createServices: () => {
          order.push("services");
          throw failure;
        },
        defineElement: vi.fn(),
        installErrorReporting: () => {
          order.push("reporting");
          return () => undefined;
        },
        reload: vi.fn(),
        links: LINKS,
      }),
    ).toThrow(failure);
    expect(order).toEqual(["reporting", "services"]);
  });

  it("installs error reporting before it touches the page", () => {
    document.body.innerHTML = "";
    const installErrorReporting = vi.fn(() => () => undefined);

    expect(() =>
      startMapPage({
        document,
        createServices: () => createFakeServices(),
        defineElement: vi.fn(),
        installErrorReporting,
        reload: vi.fn(),
        links: LINKS,
      }),
    ).toThrow(/nothing that matches/);
    expect(installErrorReporting).toHaveBeenCalledTimes(1);
  });

  it("starts reporting errors first and defines the element", () => {
    const { installErrorReporting, defineElement } = start();

    expect(installErrorReporting).toHaveBeenCalledTimes(1);
    expect(defineElement).toHaveBeenCalled();
  });

  it("makes the map element, given the services, the region id, the landmark, the tools and the starting view", () => {
    const { element, services } = start();

    expect(document.querySelectorAll("mapcairn-map")).toHaveLength(1);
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

  it("puts the element in the stage before the placeholder, so the placeholder stays over it", () => {
    const { element } = start();
    const stage = document.querySelector("[data-map-stage]");

    expect(stage?.firstElementChild).toBe(element);
    expect(element.nextElementSibling?.id).toBe("map");
    expect(element.className).not.toBe("");
  });

  it("reads the language from one message store, the one the page follows and the element reads", async () => {
    const services = createFakeServices({
      messages: createMessageCatalogue(
        PSEUDO_TAG,
        PSEUDO_CATALOGUE,
        EN_GB_CATALOGUE,
      ),
    });
    const { element } = start(services);

    expect(element.messageStore).toBeDefined();
    expect(element.messageStore?.getState().messages.language).toBe(PSEUDO_TAG);
    expect(document.documentElement.lang).toBe(PSEUDO_TAG);
    expect(document.title).toBe(
      `MapCairn | ${PSEUDO_CATALOGUE["host.title.map"]}`,
    );
    expect(document.querySelector("a")?.textContent).toBe(
      PSEUDO_CATALOGUE["ui.skipToMap"],
    );
  });

  it("is given the page's reading direction, which it follows, so the element writes none of its own", async () => {
    const { element } = start(
      createFakeServices({
        messages: new FakeMessageCatalogue({ language: "ar" }),
      }),
    );
    expect(document.documentElement.dir).toBe("rtl");
    expect(element.getAttribute("dir")).toBe("rtl");

    document.documentElement.dir = "ltr";

    await vi.waitFor(() => expect(element.getAttribute("dir")).toBe("ltr"));
  });

  it("is given the host's words and links as data", () => {
    const { element } = start();

    expect(element.notes).toBe(MAP_NOTES);
    expect(element.privacyHref).toBe(PRIVACY_HREF);
    expect(element.about).toBe(MAP_ABOUT);
    expect(element.creditsLink).toBe(MAP_CREDITS_LINK);
    expect(element.engineNotice).toBe(MAP_ENGINE_NOTICE);
  });

  it("registers the site's own commands with the element, which go where the page's links go", () => {
    const { element } = start();

    expect(element.registerCommands).toHaveBeenCalledTimes(1);
    const [source] = element.registerCommands.mock.calls[0] as [
      () => { id: string; run: () => void }[],
    ];
    expect(source().map((command) => command.id)).toEqual([
      "site.privacy",
      "site.about",
      "site.source",
    ]);
    source()[0]?.run();
    expect(LINKS.goTo).toHaveBeenCalledWith(PRIVACY_HREF);
  });

  it.each([
    ["en-GB", EN_GB_CATALOGUE],
    [PSEUDO_TAG, PSEUDO_CATALOGUE],
  ] as const)("mounts the map in %s", (language, catalogue) => {
    const { element } = start(
      createFakeServices({
        messages: createMessageCatalogue(language, catalogue, EN_GB_CATALOGUE),
      }),
    );

    expect(element.messageStore?.getState().messages.language).toBe(language);
  });

  it("draws the brand into the element's container, and keeps the template for the server's copy", () => {
    const { element } = start();

    expect(element.brand.querySelector('[data-testid="brand-mark"]')).not.toBe(
      null,
    );
    expect(element.brand.textContent).toContain("MapCairn");
    expect(
      document.querySelector("template[data-brand-template]"),
    ).not.toBeNull();
  });

  it("reloads the page when the notice's button is pressed, and not before", () => {
    const { element, reload } = start();
    expect(reload).not.toHaveBeenCalled();

    element.dispatchEvent(
      new CustomEvent("mapcairn-notice-action", {
        detail: { notice: "engine" },
        cancelable: true,
      }),
    );

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("makes the skip link move focus to the map region's id", () => {
    start();
    const link = document.querySelector("a") as HTMLAnchorElement;

    link.click();

    expect(document.activeElement?.id).toBe("map");
  });

  it("fails, naming what is missing, when the server's markup has no stage", () => {
    document.body.innerHTML = "";

    expect(() => start()).toThrow(/data-map-stage/);
  });
});

describe("a start-up failure after error reporting is installed", () => {
  const failure = new Error("services failed");

  function startFailing(services?: () => never) {
    const reload = vi.fn();
    const run = () =>
      startMapPage({
        document,
        createServices:
          services ??
          (() => {
            throw failure;
          }),
        defineElement: vi.fn(),
        installErrorReporting: () => () => undefined,
        reload,
        links: LINKS,
      });
    return { run, reload };
  }

  it("replaces the skeleton with the notice the element shows for a map that cannot start, and throws the failure again for the reporter", () => {
    const { run } = startFailing();

    expect(run).toThrow(failure);

    const placeholder = document.querySelector("[data-map-placeholder]");
    expect(placeholder?.hasAttribute("aria-busy")).toBe(false);
    expect(placeholder?.id).toBe(MAP_REGION_ID);
    const notice = placeholder?.querySelector(
      '[data-testid="map-start-failure"]',
    );
    expect(notice?.textContent).toContain(
      EN_GB_CATALOGUE["app.banner.engineFailed"],
    );
    expect(placeholder?.children).toHaveLength(1);
  });

  it("moves focus to the notice, which is focusable but not in the tab order", () => {
    const { run } = startFailing();
    expect(run).toThrow();

    const card = document.querySelector('[data-testid="map-start-failure"]');
    expect(document.activeElement).toBe(card);
    expect(card?.getAttribute("tabindex")).toBe("-1");
  });

  it("shows the notice over the element when the failure comes after it is in the stage", () => {
    const services = createFakeServices();
    const broken = {
      get basemaps(): never {
        throw failure;
      },
    };
    const { run } = startFailing(
      () => ({ ...services, basemaps: broken }) as never,
    );

    expect(run).toThrow(failure);

    const stage = document.querySelector("[data-map-stage]");
    expect(stage?.firstElementChild?.localName).toBe("mapcairn-map");
    expect(
      document.querySelector(
        '[data-map-placeholder] [data-testid="map-start-failure"]',
      ),
    ).not.toBe(null);
  });

  it("offers a button that reloads the page", () => {
    const { run, reload } = startFailing();
    expect(run).toThrow();

    const button = document.querySelector("[data-map-placeholder] button");
    expect(button?.textContent).toBe(EN_GB_CATALOGUE["app.reload"]);
    expect(reload).not.toHaveBeenCalled();
    (button as HTMLButtonElement).click();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("speaks the visitor's language once the message store exists", () => {
    const services = createFakeServices({
      messages: createMessageCatalogue(
        PSEUDO_TAG,
        PSEUDO_CATALOGUE,
        EN_GB_CATALOGUE,
      ),
    });
    document
      .querySelector("[data-map-stage]")
      ?.removeAttribute("data-map-stage");
    const { run } = startFailing(() => services as never);

    expect(run).toThrow(/nothing that matches/);

    expect(
      document.querySelector('[data-testid="map-start-failure"]')?.textContent,
    ).toContain(PSEUDO_CATALOGUE["app.banner.engineFailed"]);
  });

  it("shows nothing when the page has no placeholder, and still throws", () => {
    document.body.innerHTML = "";
    const { run } = startFailing();

    expect(run).toThrow(failure);
    expect(document.body.innerHTML).toBe("");
  });
});

describe("the placeholder over the map element", () => {
  it("stays until the element holds its map region, then goes before the browser paints", async () => {
    const { element } = start();
    expect(
      document.querySelector('[data-testid="map-placeholder"]'),
    ).not.toBeNull();

    draw(element);
    // The observer's microtask, which runs before paint.
    await Promise.resolve();

    expect(
      document.querySelector('[data-testid="map-placeholder"]'),
    ).toBeNull();
  });

  it("goes at once when the element already holds its region", () => {
    alreadyDrawn.value = true;

    start();

    expect(
      document.querySelector('[data-testid="map-placeholder"]'),
    ).toBeNull();
  });
});

describe("the WebMCP tools over the element", () => {
  function tool(name: string) {
    const found = registered.filter((entry) => entry.name === name).at(-1);
    expect(found, name).toBeDefined();
    return found as { execute: (input: unknown) => Promise<unknown> };
  }

  it("register the five tools of the map", () => {
    start();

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
    const { element } = start();
    const [id = ""] = basemapChoices(BUILT_IN_BASEMAP_CATALOGUE);

    await tool("set-map-basemap").execute({ basemap: id });

    expect(element.chooseBasemap).toHaveBeenCalledWith(id);
  });

  it("set the theme in the settings", async () => {
    const { services } = start();

    await tool("set-app-theme").execute({ theme: "dark" });

    expect(services.settings.get().theme).toBe("dark");
  });

  it("show a search result through the element, extent and all", async () => {
    const { element, services } = start();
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
