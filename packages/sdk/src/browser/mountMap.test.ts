// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeMapAdapterFactory } from "@mapcairn/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const adapterFactory = vi.hoisted(() => vi.fn());

vi.mock("@mapcairn/adapter-maplibre", () => ({
  createMapLibreMapAdapter: adapterFactory,
}));

import { mountMap } from "./mountMap";

afterEach(() => {
  document.body.replaceChildren();
  adapterFactory.mockReset();
});

function container(): HTMLElement {
  const element = document.createElement("div");
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  document.body.append(element);
  return element;
}

/** The most the first load of the interface, compiled as it is asked for, may take on a busy machine. */
const FIRST_LOAD_TIMEOUT_MS = 30_000;

// Only the first map here waits for the code that is fetched apart, so one is
// drawn outside any test's own limit.
beforeAll(async () => {
  adapterFactory.mockImplementation(() => createFakeMapAdapterFactory()());
  const warmUp = mountMap(container());
  await warmUp.ready;
  warmUp.destroy();
  document.body.replaceChildren();
  adapterFactory.mockReset();
}, FIRST_LOAD_TIMEOUT_MS);

describe("mountMap", () => {
  it("refuses options of null with the error that says what to pass", () => {
    expect(() => mountMap(container(), null as never)).toThrow(
      "The options must be an object, or left out.",
    );
    expect(adapterFactory).not.toHaveBeenCalled();
  });

  it("starts the engine's worker from one blob made from the bundle's own copy, for every map on the page", async () => {
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:http://localhost:3000/worker");
    adapterFactory.mockImplementation(() => createFakeMapAdapterFactory()());
    const first = mountMap(container());
    const second = mountMap(container());
    await Promise.all([first.ready, second.ready]);
    for (const [options] of adapterFactory.mock.calls) {
      await expect(options.loadWorkerUrl()).resolves.toBe(
        "blob:http://localhost:3000/worker",
      );
    }
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] ?? [];
    expect((blob as Blob).type).toBe("text/javascript");
    first.destroy();
    second.destroy();
  });
});
