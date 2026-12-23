// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  type MapCommand,
  type MapCommandGroup,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { destroyMounted, harness } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";

afterEach(destroyMounted);

let counter = 0;

const GROUP: MapCommandGroup = { id: "tools", title: "Tools", order: 0 };

const command = (id: string, title: string): MapCommand => ({
  id,
  title,
  group: GROUP,
  run: () => undefined,
});

/** An element of `map`'s own definition on fake services. */
function newElement(): MapCairnMapElement {
  counter += 1;
  const name = `test-palette-${counter}`;
  defineMapCairnElement(name);
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.services = createFakeServices({
    createMapAdapter: harness().dependencies.createMapAdapter,
  });
  return element;
}

const optionTexts = (element: HTMLElement) =>
  vi.waitFor(() => {
    const texts = [...element.querySelectorAll('[role="option"]')].map(
      (option) => option.textContent?.trim(),
    );
    expect(texts.length).toBeGreaterThan(0);
    return texts;
  });

describe("the command palette on the element", () => {
  it("takes commands before the map is drawn, and shows them once it is", async () => {
    const element = newElement();
    element.registerCommands(() => [command("go", "Go north")]);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());

    element.openCommandPalette();

    expect(await optionTexts(element)).toEqual([
      expect.stringContaining("Go north"),
    ]);
  });

  it("keeps its registrations when the map is drawn again", async () => {
    const element = newElement();
    element.registerCommands(() => [command("go", "Go north")]);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    const before = element.map;

    element.setAttribute("label", "Depots");
    await vi.waitFor(() => expect(element.map).not.toBe(before));
    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="map-chrome"]'),
      ).not.toBeNull(),
    );
    element.openCommandPalette();

    expect(await optionTexts(element)).toEqual([
      expect.stringContaining("Go north"),
    ]);
  });

  it("stops offering a source once the function it returned is called, and ignores a second call", async () => {
    const element = newElement();
    const stop = element.registerCommands(() => [command("go", "Go north")]);
    element.registerCommands(() => [command("stay", "Stay put")]);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());

    stop();
    stop();
    element.openCommandPalette();

    expect(await optionTexts(element)).toEqual([
      expect.stringContaining("Stay put"),
    ]);
  });

  it("does nothing while it has no map", () => {
    const element = newElement();
    expect(() => element.openCommandPalette()).not.toThrow();
    expect(element.querySelector("dialog")).toBeNull();
  });
});
