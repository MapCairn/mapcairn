// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type RequestHook, RequestHookError } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";

type Transform = (url: string, type: string) => unknown;

// happy-dom has no WebGL, so the engine is a stand-in that keeps the options
// the adapter built it with and stops there. What matters here is the request
// policy those options hold, which is the real adapter's.
const engine = vi.hoisted(() => ({
  transforms: [] as Transform[],
}));

vi.mock("maplibre-gl", () => ({
  Map: class {
    constructor(options: { transformRequest: Transform }) {
      engine.transforms.push(options.transformRequest);
      throw new Error("The stand-in engine does not draw.");
    }
  },
  GPUInitializationError: class extends Error {},
  setWorkerUrl: vi.fn(),
}));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));

import { mountMap } from "./mountMap";

const TILE_URL = "https://tiles.test/1/2/3.pbf";
const SECRET = "tok-4e7a-secret";

afterEach(() => {
  document.body.replaceChildren();
  engine.transforms.length = 0;
});

function container(): HTMLElement {
  const element = document.createElement("div");
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  document.body.append(element);
  return element;
}

/** Mounts a map and waits until the adapter has built the engine, then gives the engine's request transform. */
async function transformOf(
  requestInit: RequestHook | undefined,
): Promise<Transform> {
  const map = mountMap(container(), { requestInit });
  await vi.waitFor(() => expect(engine.transforms).toHaveLength(1), {
    timeout: 30_000,
  });
  map.destroy();
  const [transform] = engine.transforms;
  if (transform === undefined) {
    throw new Error("The engine was not built.");
  }
  return transform;
}

describe("mountMap requestInit", () => {
  it("adds the hook's headers and credentials mode to a tile request", async () => {
    const requestInit = vi.fn<RequestHook>(() => ({
      headers: { Authorization: `Bearer ${SECRET}` },
      credentials: "include",
    }));
    const transform = await transformOf(requestInit);
    await expect(transform(TILE_URL, "Tile")).resolves.toMatchObject({
      url: TILE_URL,
      headers: { authorization: `Bearer ${SECRET}` },
      credentials: "include",
    });
    expect(requestInit).toHaveBeenCalledWith({ url: TILE_URL });
  });

  it("fails a request with a hook that throws as the fixed error, with no text of the hook", async () => {
    const transform = await transformOf(() => {
      throw new Error(`leaks ${SECRET}`);
    });
    const failure: unknown = await Promise.resolve(
      transform(TILE_URL, "Tile"),
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(RequestHookError);
    expect(JSON.stringify(failure)).not.toContain(SECRET);
    expect(String((failure as Error).message)).not.toContain(SECRET);
    expect((failure as Error).cause).toBeUndefined();
  });

  it("changes nothing for a map mounted without a hook", async () => {
    const transform = await transformOf(undefined);
    expect(await transform(TILE_URL, "Tile")).not.toHaveProperty("headers");
  });

  it("refuses a requestInit that is not a function, naming the option", () => {
    expect(() =>
      mountMap(container(), { requestInit: "token" as never }),
    ).toThrow(/requestInit/);
  });
});
