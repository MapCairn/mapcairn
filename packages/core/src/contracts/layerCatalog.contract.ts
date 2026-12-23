// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import type { LayerDefinition } from "../layers/definition";
import type { CatalogState, LayerCatalog } from "../ports/layers";

/** What the layer catalog contract needs besides the catalog itself. */
export interface LayerCatalogControls {
  /** The layers the catalog holds once it is ready, in order. May be empty. */
  readonly layers: readonly LayerDefinition[];
  /**
   * Brings the catalog to its first ready state and resolves once it is
   * there. A catalog that starts ready resolves at once. The contract
   * never assumes a state changes, because a static catalog never does.
   */
  settle(): Promise<void>;
}

/** One layer catalog under test, with its controls. */
export interface LayerCatalogSubject {
  /** The layer catalog under test. */
  readonly catalog: LayerCatalog;
  /** How the contract scripts it. */
  readonly controls: LayerCatalogControls;
}

type ReadyState = Extract<CatalogState, { status: "ready" }>;

function ready(catalog: LayerCatalog): ReadyState {
  const state = catalog.getState();
  if (state.status !== "ready") {
    throw new Error(`expected a ready catalog, got ${state.status}`);
  }
  return state;
}

/**
 * Runs the shared behavioral suite for a `LayerCatalog`. Every test
 * calls `create` for a fresh subject. Run it for a catalog with no layers
 * and for one with several.
 */
export function runLayerCatalogContract(
  name: string,
  create: () => LayerCatalogSubject,
): void {
  describe(`LayerCatalog contract: ${name}`, () => {
    it("returns the same state object until something changes", () => {
      const { catalog } = create();
      expect(catalog.getState()).toBe(catalog.getState());
    });

    it("can be read without a subscription, as the server snapshot is", () => {
      const { catalog } = create();
      expect(["loading", "failed", "ready"]).toContain(
        catalog.getState().status,
      );
    });

    it("lists the layers it was built with, in order, once ready", async () => {
      const { catalog, controls } = create();
      await controls.settle();
      expect(ready(catalog).layers).toEqual(controls.layers);
    });

    it("lists layers that each have a non-empty id and name", async () => {
      const { catalog, controls } = create();
      await controls.settle();
      for (const layer of ready(catalog).layers) {
        expect(layer.id).not.toBe("");
        expect(layer.name).not.toBe("");
      }
    });

    it("lists unique ids", async () => {
      const { catalog, controls } = create();
      await controls.settle();
      const ids = ready(catalog).layers.map((layer) => layer.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("is ready with nothing skipped and no refresh under way once settled", async () => {
      const { catalog, controls } = create();
      await controls.settle();
      expect(ready(catalog).skipped).toEqual([]);
      expect(ready(catalog).refresh).toBe("idle");
    });

    it("never rejects a refresh, whether or not one is already under way", async () => {
      const { catalog, controls } = create();
      await expect(catalog.refresh()).resolves.toBeUndefined();
      await controls.settle();
      await expect(
        Promise.all([catalog.refresh(), catalog.refresh()]),
      ).resolves.toEqual([undefined, undefined]);
    });

    it("is ready with the same layers after a refresh", async () => {
      const { catalog, controls } = create();
      await controls.settle();
      await catalog.refresh();
      expect(ready(catalog).layers).toEqual(controls.layers);
      expect(ready(catalog).refresh).toBe("idle");
    });

    it("tells a subscriber about each change, each time with a new state", async () => {
      const { catalog, controls } = create();
      const seen: CatalogState[] = [catalog.getState()];
      catalog.subscribe(() => {
        seen.push(catalog.getState());
      });
      await controls.settle();
      await catalog.refresh();
      seen.forEach((state, index) => {
        if (index > 0) {
          expect(state).not.toBe(seen[index - 1]);
        }
      });
    });

    it("stops telling a subscriber once it unsubscribes", async () => {
      const { catalog } = create();
      const listener = vi.fn();
      const unsubscribe = catalog.subscribe(listener);
      unsubscribe();
      await catalog.refresh();
      expect(listener).not.toHaveBeenCalled();
    });
  });
}
