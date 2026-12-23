// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The drawn shapes in the palette of a mounted map: which are listed, and what
 * choosing one does. The dialog itself is tested in `PaletteElement.test.ts`.
 */
import {
  type DrawShape,
  encodeShapes,
  type FakeMapAdapter,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);

const TRIANGLE: DrawShape = {
  id: "a",
  kind: "polygon",
  label: "",
  done: true,
  vertices: [
    { lat: 40, lng: 10 },
    { lat: 40, lng: 12 },
    { lat: 42, lng: 11 },
  ],
};

const LINE: DrawShape = {
  id: "b",
  kind: "line",
  label: "",
  done: true,
  vertices: [
    { lat: -30, lng: 20 },
    { lat: -31, lng: 21 },
  ],
};

const SPOT: DrawShape = {
  id: "c",
  kind: "point",
  label: "",
  done: true,
  vertices: [{ lat: 5, lng: 6 }],
};

const TOOLBAR = '[data-testid="draw-toolbar"]';

async function mapWith(
  options: MapCairnOptions,
  shapes: readonly DrawShape[] = [],
) {
  const element = container();
  const tools = harness();
  const handle = remember(
    mount(element, options, {
      ...tools.dependencies,
      decorateServices: (services: Services) => ({
        ...services,
        url: new MemoryUrlState({ shapes: encodeShapes(shapes) ?? "" }),
      }),
    }),
  );
  await drawn(handle);
  await vi.waitFor(() =>
    expect(element.querySelector("[data-map-host]")).not.toBeNull(),
  );
  return {
    element,
    handle,
    adapter: () => tools.adapters[0] as FakeMapAdapter,
  };
}

type Mounted = Awaited<ReturnType<typeof mapWith>>;

async function openAndType(
  { element, handle }: Mounted,
  text = "",
): Promise<void> {
  handle.openCommandPalette();
  const field = await vi.waitFor(() => {
    const found = element.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLInputElement;
  });
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function rows(element: HTMLElement): string[] {
  return [...element.querySelectorAll('dialog [role="option"]')].map(
    (option) => option.querySelector("bdi, span")?.textContent ?? "",
  );
}

function enter(element: HTMLElement): void {
  (
    element.querySelector('input[role="combobox"]') as HTMLElement
  ).dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );
}

describe("a drawn shape's command", () => {
  it("is found by the shape's name, and Enter opens Draw on that shape", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE, LINE]);
    const { element } = mounted;

    await openAndType(mounted, "area");
    await vi.waitFor(() => expect(rows(element)).toEqual(["Area 1"]));
    enter(element);

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="draw-status"]')?.textContent,
      ).toBe("Area 1"),
    );
    expect(element.querySelector(TOOLBAR)).not.toBeNull();
    expect((await button(element, "Draw")).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("shows the shape on the map, whole and clear of the chrome", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE, LINE]);
    const fitBounds = vi.spyOn(mounted.adapter(), "fitBounds");

    await openAndType(mounted, "area");
    await vi.waitFor(() => expect(rows(mounted.element)).toHaveLength(1));
    enter(mounted.element);

    await vi.waitFor(() => expect(fitBounds).toHaveBeenCalledTimes(1));
    const [box, options] = fitBounds.mock.calls[0] ?? [];
    expect(box).toEqual({ south: 40, west: 10, north: 42, east: 12 });
    expect(options?.maxZoom).toBe(16);
    expect(Object.values(options?.padding ?? {}).some((px) => px > 32)).toBe(
      true,
    );
    const { center, zoom } = mounted.adapter().getView();
    expect(center.lat).toBeCloseTo(41, 0);
    expect(center.lng).toBeCloseTo(11, 0);
    // Every corner is inside the view the fit chose.
    const span = 360 / 2 ** zoom;
    for (const corner of TRIANGLE.vertices) {
      expect(Math.abs(corner.lng - center.lng)).toBeLessThan(span * 2);
    }
  });

  it("runs the shape that was found when another is also drawn", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE, LINE]);

    await openAndType(mounted, "line");
    await vi.waitFor(() => expect(rows(mounted.element)).toEqual(["Line 1"]));
    enter(mounted.element);

    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="draw-status"]')
          ?.textContent,
      ).toBe("Line 1"),
    );
  });

  it("puts the Shapes group after the other groups, in the order they are designed", async () => {
    const mounted = await mapWith({ tools: ["draw", "layers", "settings"] }, [
      TRIANGLE,
    ]);

    await openAndType(mounted, "");

    await vi.waitFor(() => {
      const headings = [
        ...mounted.element.querySelectorAll('dialog [role="group"]'),
      ].map((group) => group.textContent?.trim().split("\n")[0]?.trim());
      expect(headings).toEqual([
        "Tools",
        "Map style",
        "Theme",
        "Units",
        "Map shape",
        "Shapes",
      ]);
    });
  });

  it("shows a single point without zooming past the cap", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [SPOT]);

    await openAndType(mounted, "point");
    await vi.waitFor(() => expect(rows(mounted.element)).toHaveLength(1));
    enter(mounted.element);

    await vi.waitFor(() => {
      const view = mounted.adapter().getView();
      expect(view.center.lat).toBeCloseTo(5, 0);
      expect(view.zoom).toBe(16);
    });
  });

  it("lists every finished shape, in the order they were drawn, under Shapes", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE, LINE, SPOT]);

    await openAndType(mounted, "shapes");

    await vi.waitFor(() =>
      expect(rows(mounted.element)).toEqual(["Area 1", "Line 1", "Point 1"]),
    );
    expect(
      mounted.element.querySelector('dialog [role="group"]')?.textContent,
    ).toContain("Shapes");
  });

  it("is absent without the Draw tool", async () => {
    const mounted = await mapWith({ tools: ["layers"] }, [TRIANGLE]);

    await openAndType(mounted, "area");

    await vi.waitFor(() =>
      expect(rows(mounted.element)).not.toContain("Area 1"),
    );
  });

  it("has no group while nothing is drawn", async () => {
    const mounted = await mapWith({ tools: ["draw"] });

    await openAndType(mounted, "");

    await vi.waitFor(() =>
      expect(rows(mounted.element).length).toBeGreaterThan(0),
    );
    expect(mounted.element.querySelector("dialog")?.textContent).not.toContain(
      "Shapes",
    );
  });

  it("leaves out a shape that is still being drawn", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE]);
    (await button(mounted.element, "Draw")).click();
    await vi.waitFor(() =>
      expect(mounted.element.querySelector(TOOLBAR)).not.toBeNull(),
    );
    mounted.adapter().simulateClick({ lat: 1, lng: 1 });
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="draw-status"]')
          ?.textContent,
      ).toContain("Line 1, 1 point"),
    );

    await openAndType(mounted, "shapes");

    await vi.waitFor(() => expect(rows(mounted.element)).toEqual(["Area 1"]));
  });

  it("selects the shape while Draw is open with a shape still being drawn, which stays", async () => {
    const mounted = await mapWith({ tools: ["draw"] }, [TRIANGLE]);
    (await button(mounted.element, "Draw")).click();
    await vi.waitFor(() =>
      expect(mounted.element.querySelector(TOOLBAR)).not.toBeNull(),
    );
    mounted.adapter().simulateClick({ lat: 1, lng: 1 });
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="draw-status"]')
          ?.textContent,
      ).toContain("Line 1, 1 point"),
    );

    await openAndType(mounted, "area");
    await vi.waitFor(() => expect(rows(mounted.element)).toEqual(["Area 1"]));
    enter(mounted.element);

    // The shape being drawn keeps the status line, as it does when the
    // Shapes sheet selects a shape; the chosen shape shows its handles.
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelectorAll('[data-testid="draw-handle"]'),
      ).not.toHaveLength(0),
    );
    expect(
      mounted.element.querySelector('[data-testid="draw-status"]')?.textContent,
    ).toContain("Line 1, 1 point");
  });

  it("is matched by a name in Afrikaans", async () => {
    const mounted = await mapWith(
      {
        tools: ["draw"],
        language: "af",
        languages: [
          {
            tag: "af",
            label: "Afrikaans",
            messages: { "draw.shapeLabel.polygon": "Veelhoek {serial}" },
          },
        ],
      },
      [TRIANGLE],
    );

    await openAndType(mounted, "veelhoek");
    await vi.waitFor(() =>
      expect(rows(mounted.element)).toEqual(["Veelhoek 1"]),
    );

    await openAndType(mounted, "veelhoek 1");
    await vi.waitFor(() =>
      expect(rows(mounted.element)).toEqual(["Veelhoek 1"]),
    );
  });
});
