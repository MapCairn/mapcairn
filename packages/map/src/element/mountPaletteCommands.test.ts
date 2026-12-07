// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The commands the SDK registers in the palette of a mounted map: which
 * exist for which tools, what they do, and what they say about the state they
 * mirror. The dialog itself is tested in `PaletteElement.test.ts`.
 */
import {
  createPaletteRegistry,
  FakeLayerSource,
  FakeLocationProvider,
  FakeRoutingProvider,
  MemoryUrlState,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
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
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

interface Mounted {
  readonly element: HTMLElement;
  readonly handle: MapHandle;
  /** The services the map was built over, as the page's own settings store holds them. */
  readonly services: () => Services;
}

async function mapWith(
  options: MapCairnOptions,
  decorate: (services: Services) => Services = (services) => services,
): Promise<Mounted> {
  const element = container();
  let built: Services | undefined;
  const handle = remember(
    mount(element, options, {
      ...harness().dependencies,
      decorateServices: (services) => {
        built = decorate(services);
        return built;
      },
    }),
  );
  await drawn(handle);
  await vi.waitFor(() =>
    expect(element.querySelector("[data-map-host]")).not.toBeNull(),
  );
  return { element, handle, services: () => built as Services };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

const dialogOf = (element: HTMLElement) =>
  element.querySelector("dialog") as HTMLDialogElement;

/** Opens the palette and types `text`, then waits for the list to draw. */
async function openAndType(
  { element, handle }: Mounted,
  text = "",
): Promise<void> {
  handle.openPalette();
  const field = (await find(
    element,
    'input[role="combobox"]',
  )) as HTMLInputElement;
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * What each listed row says: its title, then its reason after a dash and its
 * detail in brackets, each only when the row has one.
 */
function rows(element: HTMLElement): string[] {
  return [...element.querySelectorAll('dialog [role="option"]')].map(
    (option) => {
      const [text, detail] = [...option.children];
      const [title, reason] = [...(text?.children ?? [])];
      return [
        title?.textContent ?? "",
        reason === undefined ? "" : ` — ${reason.textContent}`,
        detail === undefined ? "" : ` [${detail.textContent}]`,
      ].join("");
    },
  );
}

async function expectRows(
  element: HTMLElement,
  expected: readonly string[],
): Promise<void> {
  await vi.waitFor(() => expect(rows(element)).toEqual(expected));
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

/** The ids of the layers that are on, as the handle reports them. */
function layersOn(handle: MapHandle): string[] {
  return handle.layersState
    .getState()
    .layers.filter((layer) => layer.enabled)
    .map((layer) => layer.id);
}

describe("a layer's command", () => {
  it("is listed by the layer's name, turns the layer on with Enter, and then says it is on", async () => {
    const mounted = await mapWith({
      tools: ["layers"],
      layers: [SAMPLE_TILE_LAYER],
    });
    const { element, handle } = mounted;

    await openAndType(mounted, "imagery");
    await expectRows(element, ["Sample imagery [Off]"]);
    enter(element);

    await vi.waitFor(() =>
      expect(layersOn(handle)).toEqual([SAMPLE_TILE_LAYER.id]),
    );
    expect(dialogOf(element).hasAttribute("open")).toBe(false);
    await openAndType(mounted, "imagery");
    await expectRows(element, ["Sample imagery [On]"]);
  });

  it("turns a layer that is on off again", async () => {
    const mounted = await mapWith(
      { tools: ["layers"], layers: [SAMPLE_TILE_LAYER] },
      (services) => ({
        ...services,
        url: new MemoryUrlState({
          layers: { enabled: [SAMPLE_TILE_LAYER.id], controls: {} },
        }),
      }),
    );

    await openAndType(mounted, "imagery");
    await expectRows(mounted.element, ["Sample imagery [On]"]);
    enter(mounted.element);

    await vi.waitFor(() => expect(layersOn(mounted.handle)).toEqual([]));
  });

  it("is disabled with its reason when the layer could not be loaded", async () => {
    const source = new FakeLayerSource();
    source.fail(SAMPLE_FEED_LAYER.id, "network");
    const mounted = await mapWith(
      {
        tools: ["layers"],
        layers: [SAMPLE_FEED_LAYER],
        services: { layerSource: source },
      },
      (services) => ({
        ...services,
        url: new MemoryUrlState({
          layers: { enabled: [SAMPLE_FEED_LAYER.id], controls: {} },
        }),
      }),
    );
    await vi.waitFor(() =>
      expect(mounted.handle.layersState.getState().layers[0]?.status).toBe(
        "error",
      ),
    );

    await openAndType(mounted, "points");

    await expectRows(mounted.element, [
      "Sample points — This layer could not be loaded. Try again in Layers.",
    ]);
    expect(
      mounted.element
        .querySelector('dialog [role="option"]')
        ?.getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("is absent without the Layers tool, and when the page gave no layers", async () => {
    const without = await mapWith({
      tools: ["settings"],
      layers: [SAMPLE_TILE_LAYER],
    });
    await openAndType(without, "imagery");
    await vi.waitFor(() =>
      expect(
        without.element.querySelector('[data-testid="palette-empty"]'),
      ).not.toBeNull(),
    );
    expect(rows(without.element)).toEqual([]);

    const none = await mapWith({ tools: ["layers"] });
    await openAndType(none, "layers");
    await expectRows(none.element, ["Open Layers"]);
  });
});

describe("the tools' commands", () => {
  it("exist only for the tools the page named", async () => {
    const mounted = await mapWith({ tools: ["layers", "settings"] });

    await openAndType(mounted, "open");

    await expectRows(mounted.element, ["Open Layers", "Open Settings"]);
  });

  it("list Directions and Drawing with a provider and the tool", async () => {
    const mounted = await mapWith({
      tools: ["draw", "directions"],
      services: { routing: new FakeRoutingProvider() },
    });

    await openAndType(mounted, "");

    await vi.waitFor(() =>
      expect(rows(mounted.element)).toEqual(
        expect.arrayContaining(["Open Directions", "Open Drawing"]),
      ),
    );
  });

  it("open Directions and Drawing when run, as their own buttons do", async () => {
    const mounted = await mapWith({
      tools: ["draw", "directions"],
      services: { routing: new FakeRoutingProvider() },
    });
    const { element } = mounted;
    const directions = await button(element, "Directions");
    const draw = await button(element, "Draw");

    await openAndType(mounted, "open directions");
    enter(element);
    await vi.waitFor(() =>
      expect(directions.getAttribute("aria-expanded")).toBe("true"),
    );

    await openAndType(mounted, "open drawing");
    enter(element);
    await vi.waitFor(() =>
      expect(draw.getAttribute("aria-pressed")).toBe("true"),
    );
  });

  it("open the panel, and leave one that is already open as it is", async () => {
    const mounted = await mapWith({ tools: ["layers", "settings"] });
    const { element } = mounted;
    const settings = await button(element, "Settings");

    await openAndType(mounted, "open settings");
    enter(element);
    await vi.waitFor(() =>
      expect(settings.getAttribute("aria-expanded")).toBe("true"),
    );

    await openAndType(mounted, "open settings");
    enter(element);

    await vi.waitFor(() => expect(dialogOf(element).open).toBe(false));
    expect(settings.getAttribute("aria-expanded")).toBe("true");
  });

  it("list Show my location only with the tool, and disable it with a reason after a refusal", async () => {
    const location = new FakeLocationProvider();
    const mounted = await mapWith({
      tools: ["locate"],
      services: { location },
    });
    await openAndType(mounted, "location");
    await expectRows(mounted.element, ["Show my location"]);

    location.failWith("denied");
    enter(mounted.element);
    await vi.waitFor(() => expect(dialogOf(mounted.element).open).toBe(false));
    await openAndType(mounted, "location");

    await expectRows(mounted.element, [
      "Show my location — Location is not available. Check the site's location permission.",
    ]);
    const without = await mapWith({ tools: ["settings"] });
    await openAndType(without, "location");
    expect(rows(without.element)).toEqual([]);
  });
});

describe("the settings' commands", () => {
  it("mark the current theme, units, map shape and basemap, and change them on Enter", async () => {
    const mounted = await mapWith({ tools: ["layers", "settings"] });
    const { element } = mounted;

    // A basemap is also called Dark, so the group's title tells them apart.
    await openAndType(mounted, "theme dark");
    await expectRows(element, ["Dark"]);
    enter(element);
    await vi.waitFor(() =>
      expect(mounted.services().settings.get().theme).toBe("dark"),
    );

    await openAndType(mounted, "theme");
    // Equal matches, so the shorter title comes first.
    await expectRows(element, ["Dark [Current]", "Light", "System"]);

    await openAndType(mounted, "units imperial");
    await expectRows(element, ["Imperial"]);
    enter(element);
    await openAndType(mounted, "units");
    await expectRows(element, ["Metric", "Imperial [Current]"]);

    await openAndType(mounted, "shape globe");
    await expectRows(element, ["Globe"]);
    enter(element);
    await openAndType(mounted, "shape");
    await expectRows(element, ["Flat", "Globe [Current]"]);
  });

  it("list the basemaps and mark the one shown", async () => {
    const mounted = await mapWith({ tools: ["layers"] });

    await openAndType(mounted, "map style");

    await vi.waitFor(() => {
      const listed = rows(mounted.element);
      expect(listed.length).toBeGreaterThan(1);
      expect(listed.filter((row) => row.endsWith("[Current]"))).toHaveLength(1);
    });
  });

  it("leave out the theme and units without the Settings tool, and the map shape and basemaps without Layers", async () => {
    const mounted = await mapWith({ tools: ["directions"] });
    await openAndType(mounted, "");
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="palette-empty"]'),
      ).not.toBeNull(),
    );
    expect(rows(mounted.element)).toEqual([]);
  });
});

describe("the commands' life with the map", () => {
  it("are taken out of the registry when the map is removed", async () => {
    const registry = createPaletteRegistry();
    const element = container();
    const handle = remember(
      mount(element, { tools: ["settings"] }, harness().dependencies, {
        commands: registry,
      }),
    );
    expect(registry.commands().length).toBeGreaterThan(0);

    handle.destroy();

    expect(registry.commands()).toEqual([]);
  });

  it("lose to a host's command with the same id", async () => {
    const registry = createPaletteRegistry();
    const element = container();
    const handle = remember(
      mount(element, { tools: ["settings"] }, harness().dependencies, {
        commands: registry,
      }),
    );
    const [first] = registry.commands();
    expect(first).toBeDefined();

    handle.registerCommands(() => [
      {
        id: first?.id ?? "",
        title: "Mine",
        group: first?.group ?? { id: "x", title: "x", order: 0 },
        run: () => undefined,
        enabledWhen: () => false,
      },
    ]);

    expect(registry.commands().map((command) => command.id)).not.toContain(
      first?.id,
    );
  });
});

/** Everything the map's polite live regions say now, the app's and the dialog's. */
function spoken(element: HTMLElement): string {
  return [...element.querySelectorAll('[data-testid="live-region-polite"]')]
    .map((region) => region.textContent)
    .join(" ");
}

describe("what the commands say", () => {
  it("announces a layer turned off from the palette, as the panel does", async () => {
    const mounted = await mapWith(
      { tools: ["layers"], layers: [SAMPLE_TILE_LAYER] },
      (services) => ({
        ...services,
        url: new MemoryUrlState({
          layers: { enabled: [SAMPLE_TILE_LAYER.id], controls: {} },
        }),
      }),
    );

    await openAndType(mounted, "imagery");
    await expectRows(mounted.element, ["Sample imagery [On]"]);
    enter(mounted.element);

    await vi.waitFor(() =>
      expect(spoken(mounted.element)).toContain("1 layer turned off"),
    );
  });

  it("announces the map shape chosen, and the basemap chosen unless it is shown already", async () => {
    const mounted = await mapWith({ tools: ["layers"] });
    const { element } = mounted;

    await openAndType(mounted, "shape globe");
    await expectRows(element, ["Globe"]);
    enter(element);
    await vi.waitFor(() => expect(spoken(element)).toContain("globe"));

    await openAndType(mounted, "map style dark");
    await expectRows(element, ["Dark"]);
    enter(element);
    await vi.waitFor(() => expect(spoken(element)).toContain("Dark"));
  });

  it("does not announce a basemap that is chosen again while shown", async () => {
    const mounted = await mapWith({ tools: ["layers"] });
    const { element } = mounted;
    await openAndType(mounted, "map style");
    await vi.waitFor(() =>
      expect(
        rows(element).filter((row) => row.endsWith("[Current]")),
      ).toHaveLength(1),
    );
    const current = rows(element)
      .find((row) => row.endsWith("[Current]"))
      ?.replace(" [Current]", "");

    await openAndType(mounted, `map style ${current}`);
    await vi.waitFor(() => expect(rows(element)[0]).toContain(current));
    enter(element);
    await vi.waitFor(() => expect(dialogOf(element).open).toBe(false));

    expect(spoken(element)).not.toContain(current ?? "?");
  });

  it("chooses the basemap that is run", async () => {
    const mounted = await mapWith({ tools: ["layers"] });
    const { element } = mounted;

    await openAndType(mounted, "map style dark");
    await expectRows(element, ["Dark"]);
    enter(element);
    await vi.waitFor(() => expect(dialogOf(element).open).toBe(false));

    await openAndType(mounted, "map style dark");
    await expectRows(element, ["Dark [Current]"]);
  });

  it("says which section is open when its command finds it open", async () => {
    const mounted = await mapWith({ tools: ["layers", "settings"] });
    const { element } = mounted;

    await openAndType(mounted, "open layers");
    enter(element);
    await vi.waitFor(() => expect(dialogOf(element).open).toBe(false));
    await openAndType(mounted, "open layers");
    enter(element);

    await vi.waitFor(() =>
      expect(spoken(element)).toContain("Layers is open."),
    );
  });
});

describe("a tool's command that finds its surface open", () => {
  const cases = [
    {
      tool: "layers",
      query: "open layers",
      button: "Layers",
      attribute: "aria-expanded",
    },
    {
      tool: "directions",
      query: "open directions",
      button: "Directions",
      attribute: "aria-expanded",
    },
    {
      tool: "draw",
      query: "open drawing",
      button: "Draw",
      attribute: "aria-pressed",
    },
  ] as const;

  for (const { tool, query, button: name, attribute } of cases) {
    it(`leaves ${name} open`, async () => {
      const mounted = await mapWith({
        tools: [tool],
        services: { routing: new FakeRoutingProvider() },
      });
      const { element } = mounted;
      const control = await button(element, name);

      await openAndType(mounted, query);
      enter(element);
      await vi.waitFor(() =>
        expect(control.getAttribute(attribute)).toBe("true"),
      );
      await openAndType(mounted, query);
      enter(element);

      await vi.waitFor(() => expect(dialogOf(element).open).toBe(false));
      expect(control.getAttribute(attribute)).toBe("true");
    });
  }
});

describe("Locate me's reason", () => {
  for (const [failure, shown] of [
    ["unavailable", true],
    ["timeout", false],
  ] as const) {
    it(`${shown ? "shows" : "does not show"} a reason after ${failure}`, async () => {
      const location = new FakeLocationProvider();
      const mounted = await mapWith({
        tools: ["locate"],
        services: { location },
      });
      await openAndType(mounted, "location");
      await expectRows(mounted.element, ["Show my location"]);
      location.failWith(failure);
      enter(mounted.element);
      await vi.waitFor(() =>
        expect(dialogOf(mounted.element).open).toBe(false),
      );

      await openAndType(mounted, "location");

      await expectRows(
        mounted.element,
        shown
          ? [
              "Show my location — Location is not available. Check the site's location permission.",
            ]
          : ["Show my location"],
      );
      expect(
        mounted.element
          .querySelector('dialog [role="option"]')
          ?.hasAttribute("aria-disabled"),
      ).toBe(shown);
    });
  }
});

describe("which commands exist for which tools", () => {
  async function idsFor(options: MapCairnOptions): Promise<readonly string[]> {
    const registry = createPaletteRegistry();
    remember(
      mount(container(), options, harness().dependencies, {
        commands: registry,
      }),
    );
    return registry.commands().map((command) => command.id);
  }
  const kinds = ["layer", "basemap", "shape", "theme", "units"] as const;
  const kindsIn = (ids: readonly string[]) =>
    kinds.filter((kind) =>
      ids.some((id) => id.startsWith(`mapcairn.${kind}.`)),
    );

  it("gives the Layers tool the layers, basemaps and map shape, and no setting", async () => {
    expect(
      kindsIn(await idsFor({ tools: ["layers"], layers: [SAMPLE_TILE_LAYER] })),
    ).toEqual(["layer", "basemap", "shape"]);
  });

  it("gives the Settings tool the theme and units, and nothing of the Layers tool", async () => {
    expect(
      kindsIn(
        await idsFor({ tools: ["settings"], layers: [SAMPLE_TILE_LAYER] }),
      ),
    ).toEqual(["theme", "units"]);
  });

  it("gives Directions no command without a routing provider", async () => {
    expect(await idsFor({ tools: ["directions"] })).not.toContain(
      "mapcairn.tool.directions",
    );
  });

  it("puts a command of the host's own ahead of the SDK's with the same id", async () => {
    const registry = createPaletteRegistry();
    const group = { id: "x", title: "x", order: 0 };
    registry.register("host", () => [
      {
        id: "mapcairn.tool.settings",
        title: "Mine",
        group,
        run: () => undefined,
      },
    ]);
    remember(
      mount(container(), { tools: ["settings"] }, harness().dependencies, {
        commands: registry,
      }),
    );

    expect(
      registry
        .commands()
        .filter((command) => command.id === "mapcairn.tool.settings")
        .map((command) => command.title),
    ).toEqual(["Mine"]);
  });
});
