// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The key to the layers that are on: it is drawn by a mounted map whose page
 * gave layers, in the chrome's slot for it, and by none that gave none.
 */
import { FakeLayerSource, SAMPLE_ALERT_LAYER } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);

const key = (element: HTMLElement) =>
  element.querySelector<HTMLElement>('[data-testid="map-key"]');

async function mounted(options: MapCairnOptions) {
  const element = container();
  const handle = mountOn(element, harness(), options);
  await drawn(handle);
  await vi.waitFor(() =>
    expect(handle.layersState.getState().catalogue).toBe("ready"),
  );
  return { element, handle };
}

describe("the key of a mounted map", () => {
  it("lists a layer once it is on, in the chrome, and goes with it", async () => {
    const { element, handle } = await mounted({
      tools: ["map-options"],
      layers: [SAMPLE_ALERT_LAYER],
      services: { layerSource: new FakeLayerSource() },
    });
    expect(key(element)).toBeNull();

    handle.setLayerEnabled(SAMPLE_ALERT_LAYER.id, true);
    await vi.waitFor(() => expect(key(element)).not.toBeNull());
    expect(key(element)?.closest("[data-chrome-root]")).not.toBeNull();

    handle.setLayerEnabled(SAMPLE_ALERT_LAYER.id, false);
    await vi.waitFor(() => expect(key(element)).toBeNull());
  });

  it("is not drawn by a map whose page gave no layers", async () => {
    const { element } = await mounted({ tools: ["map-options"] });
    expect(key(element)).toBeNull();
  });
});
