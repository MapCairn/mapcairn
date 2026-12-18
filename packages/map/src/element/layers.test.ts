// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMapAdapter,
  type LayerDefinition,
  type LayersLoadContext,
  readyLayers,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { buildLayers } from "./layers";
import { MapCairnError } from "./MapCairnError";

const SOURCE = { load: vi.fn(), loadDetail: vi.fn(), identify: vi.fn() };

function problem(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(MapCairnError);
    expect((error as MapCairnError).kind).toBe("invalid-option");
    return (error as MapCairnError).message;
  }
  throw new Error("It did not throw.");
}

const FAKE_PLACEHOLDERS = () => new FakeMapAdapter().urlPlaceholders;

function reported() {
  const errors: MapCairnError[] = [];
  return { errors, report: (error: MapCairnError) => errors.push(error) };
}

describe("buildLayers with definitions", () => {
  it("has none when left out", () => {
    const { catalogue, present } = buildLayers(undefined, {
      layerSource: undefined,
      urlPlaceholders: FAKE_PLACEHOLDERS,
      report: () => {},
    });
    expect(present).toBe(false);
    expect(readyLayers(catalogue.getState())).toEqual([]);
  });

  it("holds valid definitions", () => {
    const { catalogue, present } = buildLayers([SAMPLE_TILE_LAYER], {
      layerSource: undefined,
      urlPlaceholders: FAKE_PLACEHOLDERS,
      report: () => {},
    });
    expect(present).toBe(true);
    expect(readyLayers(catalogue.getState()).map(({ id }) => id)).toEqual([
      SAMPLE_TILE_LAYER.id,
    ]);
  });

  it("names every problem of an invalid definition, and the fix", () => {
    const broken = { ...SAMPLE_TILE_LAYER, id: "broken", name: 3 } as never;
    const twice = [SAMPLE_TILE_LAYER, SAMPLE_TILE_LAYER];
    const message = problem(() =>
      buildLayers([broken, ...twice], {
        layerSource: undefined,
        urlPlaceholders: FAKE_PLACEHOLDERS,
        report: () => {},
      }),
    );
    expect(message).toContain("broken: ");
    expect(message).toContain(`${SAMPLE_TILE_LAYER.id}: id: duplicate`);
    expect(message).toContain("Fix each one, or remove it from layers.");
  });

  it("refuses what is neither a list nor a function", () => {
    expect(
      problem(() =>
        buildLayers("layers", {
          layerSource: undefined,
          urlPlaceholders: FAKE_PLACEHOLDERS,
          report: () => {},
        }),
      ),
    ).toBe(
      "layers must be a list of layer definitions, or a function that returns one.",
    );
  });

  it("refuses layers that need a layer source when there is none, naming each", () => {
    const message = problem(() =>
      buildLayers(
        [
          SAMPLE_TILE_LAYER,
          SAMPLE_FEED_LAYER,
          SAMPLE_HEATMAP_LAYER,
          SAMPLE_IDENTIFY_LAYER,
        ],
        {
          layerSource: undefined,
          urlPlaceholders: FAKE_PLACEHOLDERS,
          report: () => {},
        },
      ),
    );
    expect(message).toBe(
      `layers: ${SAMPLE_FEED_LAYER.id}, ${SAMPLE_HEATMAP_LAYER.id}, ${SAMPLE_IDENTIFY_LAYER.id} need services.layerSource to load their features. Pass services.layerSource, or remove them from layers.`,
    );
  });

  it("accepts them with a layer source", () => {
    expect(() =>
      buildLayers([SAMPLE_FEED_LAYER], {
        layerSource: SOURCE,
        urlPlaceholders: FAKE_PLACEHOLDERS,
        report: () => {},
      }),
    ).not.toThrow();
  });
});

describe("buildLayers with a function", () => {
  const options = (layerSource?: typeof SOURCE) => ({
    layerSource,
    urlPlaceholders: FAKE_PLACEHOLDERS,
    ...reported(),
  });

  it("loads the definitions it returns", async () => {
    const { catalogue, present } = buildLayers(
      () => Promise.resolve([SAMPLE_TILE_LAYER]),
      options(),
    );
    expect(present).toBe(true);
    catalogue.subscribe(() => {});
    await vi.waitFor(() =>
      expect(readyLayers(catalogue.getState())).toHaveLength(1),
    );
  });

  it("reports a definition it left out through the callback, and keeps the rest", async () => {
    const seen = options();
    const broken = { ...SAMPLE_TILE_LAYER, id: "broken", name: 3 };
    const { catalogue } = buildLayers(
      () =>
        Promise.resolve([
          SAMPLE_TILE_LAYER,
          broken,
        ] as unknown as LayerDefinition[]),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(seen.errors).toHaveLength(1));
    expect(seen.errors[0]?.kind).toBe("invalid-option");
    expect(seen.errors[0]?.message).toMatch(
      /^layers: "broken" was left out because it is not valid: .+ Fix the definition\.$/,
    );
    expect(readyLayers(catalogue.getState()).map(({ id }) => id)).toEqual([
      SAMPLE_TILE_LAYER.id,
    ]);
  });

  it("names a definition that has no id as such", async () => {
    const seen = options();
    const { catalogue } = buildLayers(
      () => Promise.resolve([{ name: "No id" } as unknown as LayerDefinition]),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(seen.errors).toHaveLength(1));
    expect(seen.errors[0]?.message).toMatch(
      /^layers: "\(no id\)" was left out/,
    );
  });

  it("leaves out, and reports, a loaded layer that needs a layer source when there is none", async () => {
    const seen = options();
    const { catalogue } = buildLayers(
      () => Promise.resolve([SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER]),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(seen.errors).toHaveLength(1));
    expect(seen.errors[0]?.message).toBe(
      `layers: "${SAMPLE_FEED_LAYER.id}" was left out because it needs services.layerSource to load its features. Pass services.layerSource, or remove it from layers.`,
    );
    await vi.waitFor(() =>
      expect(readyLayers(catalogue.getState()).map(({ id }) => id)).toEqual([
        SAMPLE_TILE_LAYER.id,
      ]),
    );
  });

  it("keeps a loaded layer that needs a layer source when there is one", async () => {
    const seen = options(SOURCE);
    const { catalogue } = buildLayers(
      () => Promise.resolve([SAMPLE_FEED_LAYER]),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() =>
      expect(readyLayers(catalogue.getState())).toHaveLength(1),
    );
    expect(seen.errors).toEqual([]);
  });

  it("reports a function that fails, and shows the catalogue as failed", async () => {
    const seen = options();
    const { catalogue } = buildLayers(
      () => Promise.reject(new Error("offline")),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(seen.errors).toHaveLength(1));
    expect(seen.errors[0]?.kind).toBe("layers-unavailable");
    expect(seen.errors[0]?.message).toBe(
      "layers: the function could not load the layers (offline). Fix it, or pass the definitions as a list.",
    );
    await vi.waitFor(() => expect(catalogue.getState().status).toBe("failed"));
  });

  it("is given a new context for each load and one signal for the life of the map", async () => {
    const contexts: { readonly signal: AbortSignal }[] = [];
    const { catalogue, dispose } = buildLayers((context: LayersLoadContext) => {
      contexts.push(context);
      return Promise.resolve([SAMPLE_TILE_LAYER]);
    }, options());
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(catalogue.getState().status).toBe("ready"));
    await catalogue.refresh();
    expect(contexts).toHaveLength(2);
    expect(contexts[1]).not.toBe(contexts[0]);
    expect(contexts[1]?.signal).toBe(contexts[0]?.signal);
    expect(contexts[0]?.signal.aborted).toBe(false);
    dispose();
    expect(contexts[0]?.signal.aborted).toBe(true);
  });

  it("says nothing of a load that answers after dispose, even with a layer that needs a source", async () => {
    const seen = options();
    let answer: (layers: readonly LayerDefinition[]) => void = () => {};
    const { catalogue, dispose } = buildLayers(
      () =>
        new Promise<readonly LayerDefinition[]>((resolve) => {
          answer = resolve;
        }),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(catalogue.getState().status).toBe("loading"));
    dispose();
    answer([SAMPLE_FEED_LAYER]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen.errors).toEqual([]);
    expect(catalogue.getState().status).toBe("loading");
  });

  it("says nothing of a load that fails with an AbortError after dispose", async () => {
    const seen = options();
    const { catalogue, dispose } = buildLayers(
      ({ signal }: LayersLoadContext) =>
        new Promise<readonly LayerDefinition[]>((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(
              new DOMException("The operation was aborted.", "AbortError"),
            ),
          );
        }),
      seen,
    );
    catalogue.subscribe(() => {});
    await vi.waitFor(() => expect(catalogue.getState().status).toBe("loading"));
    dispose();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen.errors).toEqual([]);
    expect(catalogue.getState().status).toBe("loading");
  });

  it("stops reporting after dispose", async () => {
    const seen = options();
    const { catalogue, dispose } = buildLayers(
      () => Promise.resolve([SAMPLE_FEED_LAYER]),
      seen,
    );
    dispose();
    catalogue.subscribe(() => {});
    await Promise.resolve();
    await Promise.resolve();
    expect(seen.errors).toEqual([]);
  });
});
