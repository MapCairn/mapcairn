// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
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
import type { MountMapError } from "./MountMapError";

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
    (tag) => createMessageCatalogue(tag, EN_GB_CATALOGUE, EN_GB_CATALOGUE),
  );
}

/** The errors an element sends. */
function errorsOf(element: HTMLElement): MountMapError[] {
  const errors: MountMapError[] = [];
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
    const element = make({ tools: "measure", zoom: "7" });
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
    const element = make({ tools: "map-options" });
    element.services = hostServices({ layers: layerCatalogue() });
    document.body.append(element);
    await settle();
    (await button(element, "Map options")).click();
    await vi.waitFor(() =>
      expect(
        element.querySelector(
          `[data-testid="layer-${SAMPLE_TILE_LAYER.id}"] [role="switch"]`,
        ),
      ).not.toBeNull(),
    );
  });

  it("takes the page's plain layers beside an empty catalogue", async () => {
    const element = make({ tools: "map-options" });
    const errors = errorsOf(element);
    element.services = hostServices();
    element.layers = [SAMPLE_TILE_LAYER];
    document.body.append(element);
    await settle();
    (await button(element, "Map options")).click();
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
    const only = BUILT_IN_BASEMAP_CATALOGUE.basemaps[0];
    element.services = hostServices({ basemaps: BUILT_IN_BASEMAP_CATALOGUE });
    document.body.append(element);
    await settle();
    expect(errors[0]?.message).toContain(only?.id);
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

  it("refuses a language its catalogue does not offer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const element = make({ language: "fr" });
    const errors = errorsOf(element);
    element.services = hostServices({ languages: languageCatalogue() });
    document.body.append(element);
    await settle();
    expect(errors[0]?.message).toContain('language "fr" is not offered');
    expect(errors[0]?.message).toContain("en-GB, af");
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
    "%s: is a MountMapError that names the fix, and no map",
    async (name, services, give, fix) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const element = make({ tools: "map-options" });
      const errors = errorsOf(element);
      const given = services();
      element.services = given;
      give(element);
      document.body.append(element);
      await settle();
      expect(errors.map((error) => [error.name, error.kind])).toEqual([
        ["MountMapError", "invalid-option"],
      ]);
      expect(errors[0]?.message).toContain(`Remove ${name}`);
      expect(errors[0]?.message).toContain(fix);
      expect(element.map).toBeUndefined();
      expect(element.hasAttribute("data-mapcairn")).toBe(false);
      expect(given.fakes.maps).toHaveLength(0);
    },
  );

  it("does not ask the layers function for layers that cannot be used", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn(() => Promise.resolve([SAMPLE_TILE_LAYER]));
    const element = make({ tools: "map-options" });
    element.services = hostServices({ layers: layerCatalogue() });
    element.layers = load;
    document.body.append(element);
    await settle();
    expect(load).not.toHaveBeenCalled();
  });
});
