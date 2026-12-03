// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What the chrome of a mounted map hands the measure toolbar, the draw toolbar
 * and the key, which read neither the page nor the services: the page's reading
 * direction, and an id prefix of its own for each key.
 */
import { FakeLayerSource, SAMPLE_ALERT_LAYER } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";

afterEach(() => {
  document.documentElement.removeAttribute("dir");
  destroyMounted();
});

async function mounted(options: MapCairnOptions) {
  const element = container();
  const handle = mountOn(element, harness(), options);
  await drawn(handle);
  return { element, handle };
}

const switchOf = (element: HTMLElement) =>
  vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>('[role="radiogroup"]');
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });

describe("the reading direction the chrome hands the toolbars", () => {
  it("reaches the measure toolbar's switch", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { element } = await mounted({ tools: ["measure"] });

    (await button(element, "Measure distance and area")).click();

    expect(await switchOf(element)).toHaveAttribute("dir", "rtl");
  });

  it("reaches the draw toolbar's switch", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { element } = await mounted({ tools: ["draw"] });

    (await button(element, "Draw shapes")).click();

    expect(await switchOf(element)).toHaveAttribute("dir", "rtl");
  });
});

describe("the id prefix the chrome hands the key", () => {
  it("is different for each map, so two keys on a page never share an id", async () => {
    const options: MapCairnOptions = {
      tools: ["map-options"],
      layers: [SAMPLE_ALERT_LAYER],
      services: { layerSource: new FakeLayerSource() },
    };
    const first = await mounted(options);
    const second = await mounted(options);
    for (const { element, handle } of [first, second]) {
      await vi.waitFor(() =>
        expect(handle.layersState.getState().catalogue).toBe("ready"),
      );
      handle.setLayerEnabled(SAMPLE_ALERT_LAYER.id, true);
      await vi.waitFor(() =>
        expect(element.querySelector('[data-testid="map-key"]')).not.toBeNull(),
      );
    }

    const ids = [first, second].map(({ element }) =>
      element
        .querySelector('[data-testid="map-key"]')
        ?.getAttribute("aria-labelledby"),
    );
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
  });
});
