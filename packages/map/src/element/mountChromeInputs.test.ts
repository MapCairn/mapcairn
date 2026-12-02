// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What the chrome of a mounted map reads from the services and hands the end
 * stack and the credits, which read none of it themselves: the zoom buttons
 * setting, the pointer, reduced motion and the credits region's id.
 */
import {
  FakeDevicePreferences,
  MemorySettingsStore,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(destroyMounted);

interface Given {
  readonly zoomButtons?: boolean | null;
  readonly finePointer?: boolean;
  readonly reducedMotion?: boolean;
}

async function drawnMap({
  zoomButtons = null,
  finePointer = true,
  reducedMotion = false,
}: Given): Promise<HTMLElement> {
  const tools = harness();
  const element = container();
  const handle = mountOn(element, {
    ...tools,
    dependencies: {
      ...tools.dependencies,
      decorateServices: (services: Services) => ({
        ...services,
        preferences: new FakeDevicePreferences({
          finePointer,
          reducedMotion,
        }),
        settings: new MemorySettingsStore({
          persistent: false,
          initial: { zoomButtons },
        }),
      }),
    },
  });
  await drawn(handle);
  return element;
}

const zoomIn = (element: HTMLElement) =>
  element.querySelector('button[aria-label="Zoom in"]');

describe("what the chrome hands the end stack", () => {
  it("shows the zoom buttons to a fine pointer and leaves them off a touch screen", async () => {
    const fine = await drawnMap({ finePointer: true });
    await vi.waitFor(() => expect(zoomIn(fine)).not.toBeNull());

    const touch = await drawnMap({ finePointer: false });
    await vi.waitFor(() =>
      expect(touch.querySelector("button")).not.toBeNull(),
    );
    expect(zoomIn(touch)).toBeNull();
  });

  it("follows the zoom buttons setting whatever the pointer", async () => {
    const on = await drawnMap({ zoomButtons: true, finePointer: false });
    await vi.waitFor(() => expect(zoomIn(on)).not.toBeNull());

    const off = await drawnMap({ zoomButtons: false, finePointer: true });
    await vi.waitFor(() => expect(off.querySelector("button")).not.toBeNull());
    expect(zoomIn(off)).toBeNull();
  });
});

describe("what the chrome hands the credits", () => {
  it("passes the preference for reduced motion", async () => {
    const quiet = await drawnMap({ reducedMotion: true });
    await vi.waitFor(() =>
      expect(quiet.querySelector("[data-chrome=attribution]")).not.toBeNull(),
    );
    const credits = quiet.querySelector(
      "[data-chrome=attribution]",
    )?.parentElement;
    expect(
      (credits as unknown as { reducedMotion: boolean }).reducedMotion,
    ).toBe(true);
  });

  it("names the credits region by an id the button points at", async () => {
    const element = await drawnMap({});
    const popover = await vi.waitFor(() => {
      const found = element.querySelector<HTMLElement>(
        "[data-chrome=attribution-popover]",
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });

    expect(popover.id).not.toBe("");
    expect(
      element
        .querySelector('button[aria-label="Map credits"]')
        ?.getAttribute("aria-controls"),
    ).toBe(popover.id);
  });
});
