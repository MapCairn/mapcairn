// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What a mounted map says when something finishes while the command palette is
 * open. The page behind the modal dialog is inert, so a message sent to the
 * map's own regions then would not be spoken: the map holds it back and says
 * it once when the dialog closes.
 */
import {
  FakeLayerSource,
  MemoryUrlState,
  SAMPLE_FEED_LAYER,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";

afterEach(destroyMounted);

const LOADED = "No sample points right now";

/** The text of the map's own live regions, and of the dialog's, which sit inside it. */
const mapPolite = (element: HTMLElement): string => {
  const own = [
    ...element.querySelectorAll('[data-testid="live-region-polite"]'),
  ].filter((node) => node.closest("dialog") === null);
  return own.map((node) => node.textContent?.trim() ?? "").join("");
};

const dialogPolite = (element: HTMLElement): string =>
  element
    .querySelector('dialog [data-testid="live-region-polite"]')
    ?.textContent?.trim() ?? "";

describe("a layer that finishes loading while the command palette is open", () => {
  it("is not said while the dialog is open, is said once when it closes, and is not repeated by the dialog", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(SAMPLE_FEED_LAYER.id, []);
    const release = source.hold();
    const element = container();
    const handle = remember(
      mount(
        element,
        {
          tools: ["layers", "commands"],
          layers: [SAMPLE_FEED_LAYER],
          services: { layerSource: source },
        },
        {
          ...harness().dependencies,
          decorateServices: (services) => ({
            ...services,
            url: new MemoryUrlState({
              layers: { enabled: [SAMPLE_FEED_LAYER.id], controls: {} },
            }),
          }),
        },
      ),
    );
    await drawn(handle);
    handle.openPalette();
    await vi.waitFor(() =>
      expect(element.querySelector("dialog")?.open).toBe(true),
    );

    release();
    await vi.waitFor(() =>
      expect(handle.layersState.getState().layers[0]?.status).not.toBe(
        "loading",
      ),
    );
    expect(mapPolite(element)).toBe("");
    expect(dialogPolite(element)).toBe("");

    (element.querySelector("dialog") as HTMLDialogElement).close();

    await vi.waitFor(() => expect(mapPolite(element)).toContain(LOADED));
    expect(dialogPolite(element)).toBe("");
  });
});
