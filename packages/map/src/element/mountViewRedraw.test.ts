// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map redraws while the view or the pointer moves: only the
 * parts that read them, so a pan costs the scale bar and the readout, not the
 * whole interface.
 */
import {
  FakeDevicePreferences,
  type FakeMapAdapter,
  type Services,
} from "@mapcairn/core";
import { fireEvent } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(() => {
  destroyMounted();
});

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function mounted() {
  const preferences = new FakeDevicePreferences();
  preferences.set({ finePointer: true });
  const tools = harness();
  const element = container(900);
  await drawn(
    mountOn(
      element,
      {
        ...tools,
        dependencies: {
          ...tools.dependencies,
          decorateServices: (services: Services) => ({
            ...services,
            preferences,
          }),
        },
      },
      { tools: ["search", "settings"] },
    ),
  );
  const host = element.querySelector<HTMLElement>('[data-testid="map-host"]');
  await vi.waitFor(() => {
    expect(host).toHaveAttribute("aria-busy", "false");
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  return { element, adapter: tools.adapters[0] as FakeMapAdapter };
}

/** The private element that draws a part of the chrome, by the start of its tag. */
function partIn(element: HTMLElement, tag: string): HTMLElement {
  const part = [...element.querySelectorAll<HTMLElement>("*")].find((found) =>
    found.tagName.startsWith(`MAPCAIRN-${tag}`),
  );
  expect(part, `the ${tag} part`).toBeDefined();
  return part as HTMLElement;
}

/**
 * What the chrome element was given for the parts a move does not change. A
 * full draw gives it new objects, so the same objects after a move say the
 * move drew only the parts that read the view.
 */
function givenToTheChrome(element: HTMLElement) {
  const chrome = partIn(element, "CHROME") as unknown as Record<
    "sheet" | "endStack",
    unknown
  >;
  return { sheet: chrome.sheet, endStack: chrome.endStack };
}

describe("a mounted map while the view moves", () => {
  it("draws the readout and the credits for a pan, and gives the chrome nothing new for the sheet and the end stack", async () => {
    const { element, adapter } = await mounted();
    const before = givenToTheChrome(element);
    expect(before.sheet).toBeDefined();
    const readoutUpdate = vi.spyOn(
      partIn(element, "READOUT") as never,
      "render",
    );

    adapter.setView({ center: { lat: 10, lng: 20 } });
    await frame();
    await frame();

    expect(readoutUpdate).toHaveBeenCalled();
    const after = givenToTheChrome(element);
    expect(after.sheet).toBe(before.sheet);
    expect(after.endStack).toBe(before.endStack);
  });

  it("draws only the readout for a pointer move, and shows the position", async () => {
    const { element } = await mounted();
    const before = givenToTheChrome(element);

    fireEvent.pointerMove(
      element.querySelector('[data-testid="map-host"]') as HTMLElement,
      { pointerType: "mouse", clientX: 20, clientY: 30 },
    );
    await frame();
    await frame();

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-chrome="cursor-coordinates"]'),
      ).not.toBeNull(),
    );
    const after = givenToTheChrome(element);
    expect(after.sheet).toBe(before.sheet);
    expect(after.endStack).toBe(before.endStack);
  });

  it("draws the readout at most every 50 ms while the view moves, and always shows the last view", async () => {
    const { element, adapter } = await mounted();
    const readout = partIn(element, "READOUT") as unknown as {
      zoom: number;
      render(): unknown;
    };
    const rendered = vi.spyOn(readout, "render");

    for (const zoom of [5, 6, 7, 8]) {
      adapter.setView({ zoom });
      await frame();
    }
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(readout.zoom).toBe(8);
    expect(rendered.mock.calls.length).toBeLessThan(4);
  });

  it("still disables the zoom button at the end of the zoom range, which the end stack draws from the view", async () => {
    const { element, adapter } = await mounted();
    expect(await button(element, "Zoom in")).not.toHaveAttribute(
      "aria-disabled",
    );

    adapter.setView({ zoom: adapter.getMaxZoom() });
    await frame();
    await frame();

    await vi.waitFor(async () =>
      expect(await button(element, "Zoom in")).toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );
  });
});
