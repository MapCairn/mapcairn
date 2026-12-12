// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeMapAdapterFactory,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeClipboard,
  FakeDevicePreferences,
  FakeFileSaver,
  FakeLayerSource,
  FakeLocationProvider,
  type FakeMapAdapter,
  FakeSearchProvider,
  FakeThemeSource,
  type MapAdapterFactory,
  MemorySettingsStore,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import { expect, vi } from "vitest";
import type { MapDefaults } from "./defaults";
import { type HostSlots, mountMapCairnWith } from "./mount";
import type { MapCairnOptions, MapHandle } from "./types";

/** What the test defaults are made over. */
export interface MountDependencies {
  /** The factory of the map adapter. */
  readonly createMapAdapter: MapAdapterFactory;
  /** Replaces the services before the interface sees them. */
  readonly decorateServices?: (services: Services) => Services;
}

/** What a test gets from {@link harness}: the dependencies and what they made. */
export interface Harness {
  readonly dependencies: MountDependencies;
  readonly adapters: FakeMapAdapter[];
}

/**
 * Defaults made of core's fakes and its English messages, over the page's own
 * providers, which draw at once. They stand in for a caller's defaults, such
 * as the browser bundle's, which this package cannot import.
 */
export function testDefaults({
  createMapAdapter,
  decorateServices,
}: MountDependencies): MapDefaults {
  return {
    definition: "a test",
    waitsForServices: false,
    offeredBy: () => ({}),
    buildServices: ({
      provided,
      basemaps,
      layers,
      languages,
      theme,
      language,
    }) => {
      const services: Services = {
        createMapAdapter,
        search: provided.search ?? new FakeSearchProvider(),
        ...(provided.suggestions === undefined
          ? {}
          : { suggestions: provided.suggestions }),
        location: provided.location ?? new FakeLocationProvider(),
        ...(provided.routing === undefined
          ? {}
          : { routing: provided.routing }),
        settings: new MemorySettingsStore({
          persistent: false,
          initial: { theme: theme ?? "system", language },
        }),
        clipboard: new FakeClipboard(),
        fileSaver: new FakeFileSaver(),
        url: new MemoryUrlState(),
        theme: new FakeThemeSource(),
        messages: createMessageCatalogue(
          "en-GB",
          EN_GB_CATALOGUE,
          EN_GB_CATALOGUE,
        ),
        preferences: new FakeDevicePreferences(),
        layers,
        ...(languages === undefined ? {} : { languages }),
        layerSource: provided.layerSource ?? new FakeLayerSource(),
        basemaps,
      };
      return {
        services: decorateServices?.(services) ?? services,
        dispose: () => {},
      };
    },
  };
}

/** `mountMapCairnWith` over {@link testDefaults}. */
export function mount(
  element: HTMLElement,
  options: MapCairnOptions,
  dependencies: MountDependencies,
  slots?: HostSlots,
): MapHandle {
  return mountMapCairnWith(element, options, testDefaults(dependencies), slots);
}

/** Dependencies that draw with the fake engine and record what they make. */
export function harness(
  factory?: (onCreate: (adapter: FakeMapAdapter) => void) => MapAdapterFactory,
): Harness {
  const adapters: FakeMapAdapter[] = [];
  const onCreate = (adapter: FakeMapAdapter) => {
    vi.spyOn(adapter, "mount");
    vi.spyOn(adapter, "setBasemap");
    adapters.push(adapter);
  };
  return {
    adapters,
    dependencies: {
      createMapAdapter: (factory ?? createFakeMapAdapterFactory)(onCreate),
    },
  };
}

/** An element with a height, as happy-dom lays out none. */
export function container(height = 300): HTMLElement {
  const element = document.createElement("div");
  element.getBoundingClientRect = () =>
    ({
      height,
      width: 400,
      top: 0,
      left: 0,
      right: 400,
      bottom: height,
    }) as DOMRect;
  document.body.append(element);
  return element;
}

const mounted: MapHandle[] = [];

/** Mounts a map and remembers it, so {@link destroyMounted} removes it. */
export function mountOn(
  element: HTMLElement,
  tools: Harness,
  options: MapCairnOptions = {},
): MapHandle {
  return remember(mount(element, options, tools.dependencies));
}

/** Remembers a handle made some other way. */
export function remember(handle: MapHandle): MapHandle {
  mounted.push(handle);
  return handle;
}

/** Destroys every remembered map and empties the page. */
export function destroyMounted(): void {
  for (const handle of mounted.splice(0)) {
    handle.destroy();
  }
  document.body.replaceChildren();
  vi.restoreAllMocks();
}

/** Resolves when the engine is drawing. */
export async function drawn(handle: MapHandle): Promise<void> {
  await handle.ready;
}

/** Whether a button has the accessible name: its `aria-label`, or, with none, its text. */
export function hasButton(element: HTMLElement, name: string): boolean {
  return [...element.querySelectorAll<HTMLElement>("button")].some(
    (candidate) =>
      candidate.getAttribute("aria-label") === name ||
      (!candidate.hasAttribute("aria-label") &&
        candidate.textContent?.trim() === name),
  );
}

/**
 * The button with an accessible name, once the interface has drawn it: one
 * named by `aria-label`, or a labelled button of the bar, named by its text.
 */
export function button(
  element: HTMLElement,
  name: string,
): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = [...element.querySelectorAll<HTMLElement>("button")].find(
      (candidate) =>
        candidate.getAttribute("aria-label") === name ||
        (!candidate.hasAttribute("aria-label") &&
          candidate.textContent?.trim() === name),
    );
    expect(found, name).not.toBeUndefined();
    return found as HTMLElement;
  });
}
