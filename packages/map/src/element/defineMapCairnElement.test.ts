// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  BUILT_IN_BASEMAP_CATALOGUE,
  createBasemapCatalogue,
  createDecoderRegistry,
  createFakeServices,
  createFormatterRegistry,
  createLanguageCatalogue,
  createMessageCatalogue,
  createStaticLayerCatalogue,
  EN_GB_CATALOGUE,
  emptyLayerCatalogue,
  type FakeServices,
  SAMPLE_TILE_LAYER,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { button } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";
import type { MapCairnError } from "./MapCairnError";

const NAME = "test-host-map";
const FALLBACK = "The map is on its way.";

/** Lets every microtask the element queued run. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function make(attributes: Record<string, string> = {}): MapCairnMapElement {
  defineMapCairnElement(NAME);
  const element = document.createElement(NAME) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  element.append(FALLBACK);
  return element;
}

/** A host's services, with no catalogue of layers unless one is given. */
function hostServices(overrides: Partial<Services> = {}): FakeServices {
  return createFakeServices({ layers: emptyLayerCatalogue, ...overrides });
}

function layerCatalogue() {
  return createStaticLayerCatalogue([SAMPLE_TILE_LAYER], {
    decoders: createDecoderRegistry(),
    urlPlaceholders: ["z", "x", "y"],
    formatters: createFormatterRegistry(),
  });
}

function languageCatalogue() {
  return createLanguageCatalogue(
    [
      { tag: "en-GB", label: "English" },
      { tag: "af", label: "Afrikaans" },
    ],
    "en-GB",
    (tag) => createMessageCatalogue(tag, EN_GB_CATALOGUE),
  );
}

/** The errors an element sends. */
function errorsOf(element: HTMLElement): MapCairnError[] {
  const errors: MapCairnError[] = [];
  element.addEventListener("mapcairn-error", (event) =>
    errors.push((event as CustomEvent).detail),
  );
  return errors;
}

afterEach(async () => {
  document.body.replaceChildren();
  await settle();
  vi.restoreAllMocks();
});

describe("the element of defineMapCairnElement without services", () => {
  it("draws nothing, makes no engine and reports no error until services is set", async () => {
    const element = make({ tools: "draw", zoom: "7" });
    const errors = errorsOf(element);
    document.body.append(element);
    await settle();
    expect(element.map).toBeUndefined();
    expect(element.textContent).toBe(FALLBACK);
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
    element.setAttribute("label", "Depots");
    await settle();
    expect(element.map).toBeUndefined();
    expect(errors).toEqual([]);

    const services = hostServices();
    element.services = services;
    await settle();
    await element.map?.ready;
    expect(element.map?.getView().zoom).toBe(7);
    expect(element.querySelector("[data-map-host]")).not.toBeNull();
    expect(services.fakes.maps).toHaveLength(1);
  });

  it("takes its map away when services is unset again", async () => {
    const element = make();
    const services = hostServices();
    element.services = services;
    document.body.append(element);
    await settle();
    await element.map?.ready;
    element.services = undefined;
    await settle();
    expect(element.map).toBeUndefined();
    expect(element.childElementCount).toBe(0);
    expect(services.fakes.maps[0]?.destroyed).toBe(true);
  });
});

describe("the whole of services", () => {
  it("lists the layers of its catalogue when the page gives none", async () => {
    const element = make({ tools: "layers" });
    element.services = hostServices({ layers: layerCatalogue() });
    document.body.append(element);
    await settle();
    (await button(element, "Layers")).click();
    await vi.waitFor(() =>
      expect(
        element.querySelector(
          `[data-testid="layer-${SAMPLE_TILE_LAYER.id}"] [role="switch"]`,
        ),
      ).not.toBeNull(),
    );
  });

  it("takes the page's plain layers beside an empty catalogue", async () => {
    const element = make({ tools: "layers" });
    const errors = errorsOf(element);
    element.services = hostServices();
    element.layers = [SAMPLE_TILE_LAYER];
    document.body.append(element);
    await settle();
    (await button(element, "Layers")).click();
    await vi.waitFor(() =>
      expect(
        element.querySelector(`[data-testid="layer-${SAMPLE_TILE_LAYER.id}"]`),
      ).not.toBeNull(),
    );
    expect(errors).toEqual([]);
  });

  it("offers its own basemaps", async () => {
    const element = make({ basemap: "nowhere" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const errors = errorsOf(element);
    const own = BUILT_IN_BASEMAP_CATALOGUE.basemaps[0] as BasemapDefinition;
    element.services = hostServices({
      basemaps: createBasemapCatalogue([{ ...own, id: "the-hosts-own" }]),
    });
    document.body.append(element);
    await settle();
    expect(errors[0]?.message).toContain("Use one of: the-hosts-own.");
  });

  it("writes a theme and a language the page wrote to the settings, and leaves them alone otherwise", async () => {
    const untouched = hostServices({ languages: languageCatalogue() });
    untouched.fakes.settings.set({ theme: "dark", language: "af" });
    const first = make();
    first.services = untouched;
    document.body.append(first);
    await settle();
    await first.map?.ready;
    expect(untouched.settings.get()).toMatchObject({
      theme: "dark",
      language: "af",
    });

    const written = hostServices({ languages: languageCatalogue() });
    const second = make({ theme: "dark", language: "af", label: "Second" });
    second.services = written;
    document.body.append(second);
    await settle();
    await second.map?.ready;
    expect(written.settings.get()).toMatchObject({
      theme: "dark",
      language: "af",
    });
  });

  it("returns the settings to the system theme when the theme attribute is removed, as the bundle's element does", async () => {
    const element = make({ theme: "dark" });
    const services = hostServices();
    element.services = services;
    document.body.append(element);
    await settle();
    await element.map?.ready;
    expect(services.settings.get().theme).toBe("dark");
    element.removeAttribute("theme");
    await settle();
    expect(services.settings.get().theme).toBe("system");
    // A map drawn again, with the attribute gone, leaves the choice as it is.
    services.settings.set({ theme: "light" });
    element.setAttribute("label", "Again");
    await settle();
    await element.map?.ready;
    expect(services.settings.get().theme).toBe("light");
  });

  it("lets a theme attribute win over the settings each time it draws the map again", async () => {
    const element = make({ theme: "dark" });
    const services = hostServices();
    element.services = services;
    document.body.append(element);
    await settle();
    await element.map?.ready;
    services.settings.set({ theme: "light" });
    expect(services.settings.get().theme).toBe("light");
    element.setAttribute("label", "Again");
    await settle();
    await element.map?.ready;
    expect(services.fakes.maps).toHaveLength(2);
    expect(services.settings.get().theme).toBe("dark");
  });

  it("refuses a language its catalogue does not offer, and says where to add one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const element = make({ language: "fr" });
    const errors = errorsOf(element);
    element.services = hostServices({ languages: languageCatalogue() });
    document.body.append(element);
    await settle();
    // Advice to add it to `languages` would lead to "given twice".
    expect(errors[0]?.message).toBe(
      'language "fr" is not offered. Use one of: en-GB, af, or add it to services.languages.',
    );
  });
});

describe("services with no search provider", () => {
  it("draw the map without the search box, and say how to add one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { search: _search, ...services } = hostServices();
    const element = make({ tools: "search draw" });
    const errors = errorsOf(element);
    element.services = services;
    document.body.append(element);
    await settle();

    expect(errors).toEqual([]);
    expect(element.map).toBeDefined();
    expect(element.querySelector('input[type="search"]')).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Pass services.search"),
    );
  });
});

describe("services that are not the whole of Services", () => {
  const REQUIRED = [
    "createMapAdapter",
    "location",
    "settings",
    "clipboard",
    "fileSaver",
    "url",
    "theme",
    "messages",
    "preferences",
    "layers",
    "layerSource",
  ] as const;

  async function refused(
    services: Services,
    give: (element: MapCairnMapElement) => void = () => {},
  ): Promise<MapCairnError[]> {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const element = make();
    const errors = errorsOf(element);
    element.services = services;
    give(element);
    document.body.append(element);
    await settle();
    expect(element.map).toBeUndefined();
    expect(element.hasAttribute("data-mapcairn")).toBe(false);
    return errors;
  }

  it.each(REQUIRED)(
    "without %s is a MapCairnError that names it, and no map",
    async (name) => {
      const given = hostServices();
      const errors = await refused({ ...given, [name]: undefined });
      expect(errors.map((error) => [error.kind, error.message])).toEqual([
        [
          "invalid-option",
          `services is missing ${name}. Pass the whole of Services, with each required member as a property of the object itself.`,
        ],
      ]);
      expect(given.fakes.maps).toHaveLength(0);
    },
  );

  it("names every member that is missing, one a prototype holds included", async () => {
    const { location, url, ...rest } = hostServices();
    const inherited = Object.assign(
      Object.create({ location }),
      rest,
    ) as Services;
    const errors = await refused(inherited);
    expect(errors[0]?.message).toContain("services is missing location, url.");
    expect(url).toBeDefined();
  });

  it("is refused before the page's layers are asked for", async () => {
    const load = vi.fn(() => Promise.resolve([SAMPLE_TILE_LAYER]));
    await refused({ ...hostServices(), url: undefined as never }, (element) => {
      element.setAttribute("tools", "layers");
      element.layers = load;
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("needs no optional member", async () => {
    const element = make();
    const {
      suggestions,
      routing,
      fileOpener,
      basemaps,
      languages,
      selection,
      featureQuery,
      ...required
    } = hostServices();
    const errors = errorsOf(element);
    element.services = required;
    document.body.append(element);
    await settle();
    await element.map?.ready;
    expect(errors).toEqual([]);
  });
});

describe("the same thing given as plain data and in services", () => {
  const AFRIKAANS = { tag: "af", label: "Afrikaans", messages: {} };

  it.each([
    [
      "layers",
      () => hostServices({ layers: layerCatalogue() }),
      (element: MapCairnMapElement) => {
        element.layers = [SAMPLE_TILE_LAYER];
      },
      "pass emptyLayerCatalogue as services.layers",
    ],
    [
      "basemaps",
      () => hostServices({ basemaps: BUILT_IN_BASEMAP_CATALOGUE }),
      (element: MapCairnMapElement) => {
        element.basemaps = BUILT_IN_BASEMAP_CATALOGUE.basemaps;
      },
      "leave services.basemaps out",
    ],
    [
      "languages",
      () => hostServices({ languages: languageCatalogue() }),
      (element: MapCairnMapElement) => {
        element.languages = [AFRIKAANS];
      },
      "leave services.languages out",
    ],
  ])(
    "%s: is a MapCairnError that names the fix, and no map",
    async (name, services, give, fix) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const element = make({ tools: "layers" });
      const errors = errorsOf(element);
      const given = services();
      element.services = given;
      give(element);
      document.body.append(element);
      await settle();
      expect(errors.map((error) => [error.name, error.kind])).toEqual([
        ["MapCairnError", "invalid-option"],
      ]);
      expect(errors[0]?.message).toContain(`Remove ${name}`);
      expect(errors[0]?.message).toContain(fix);
      expect(element.map).toBeUndefined();
      expect(element.hasAttribute("data-mapcairn")).toBe(false);
      expect(given.fakes.maps).toHaveLength(0);
    },
  );
});
