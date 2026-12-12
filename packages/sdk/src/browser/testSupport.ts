// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeMapAdapterFactory,
  type FakeMapAdapter,
  type MapAdapterFactory,
  type Services,
} from "@mapcairn/core";
import { mountMapCairnWith } from "@mapcairn/map";
import { expect, vi } from "vitest";
import { bundleDefaults } from "./services";
import type { MapCairnOptions, MapHandle } from "./types";

/** What {@link mount} draws a map with besides the bundle's defaults. */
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

/** `mountMap` over an engine the test gives, which it can also look at the services of. */
export function mount(
  element: HTMLElement,
  options: MapCairnOptions,
  { createMapAdapter, decorateServices }: MountDependencies,
): MapHandle {
  const defaults = bundleDefaults(createMapAdapter);
  return mountMapCairnWith(element, options, {
    ...defaults,
    buildServices: (input) => {
      const built = defaults.buildServices(input);
      return {
        ...built,
        services: decorateServices?.(built.services) ?? built.services,
      };
    },
  });
}

/** Dependencies for {@link mount} that draw with the fake engine and record what they make. */
export function harness(
  factory?: (onCreate: (adapter: FakeMapAdapter) => void) => MapAdapterFactory,
): Harness {
  const adapters: FakeMapAdapter[] = [];
  const onCreate = (adapter: FakeMapAdapter) => {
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

/** The button with an accessible name, or null: its label, or its visible words when it has no label. */
export function findButton(
  element: HTMLElement,
  name: string,
): HTMLElement | null {
  return (
    [...element.querySelectorAll<HTMLElement>("button")].find(
      (candidate) =>
        candidate.getAttribute("aria-label") === name ||
        (!candidate.hasAttribute("aria-label") &&
          candidate.textContent?.trim() === name),
    ) ?? null
  );
}

/** The button with an accessible name, once the interface has drawn it. */
export function button(
  element: HTMLElement,
  name: string,
): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = findButton(element, name);
    expect(found, name).not.toBeNull();
    return found as HTMLElement;
  });
}
