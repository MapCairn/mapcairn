// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeMapAdapterFactory,
  EN_GB_CATALOGUE,
  MapEngineError,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(destroyMounted);

const MESSAGE = '[data-testid="webgl-unavailable"]';

/** A map whose engine cannot start for want of WebGL. */
function withoutWebGl(): HTMLElement {
  const tools = harness((onCreate) => () => {
    const adapter = createFakeMapAdapterFactory(onCreate)();
    (adapter as unknown as { mount: () => Promise<void> }).mount = () =>
      Promise.reject(new MapEngineError("webgl-unavailable"));
    return adapter;
  });
  const element = container();
  void mountOn(element, tools).ready.catch(() => undefined);
  return element;
}

/** Waits for the message the map draws in place of the engine. */
function message(element: HTMLElement): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(MESSAGE);
    expect(found, MESSAGE).not.toBeNull();
    return found as HTMLElement;
  });
}

describe("a mounted map on a device with no WebGL", () => {
  it("says so in the map region, with the advice, and has no engine notice or reload", async () => {
    const element = withoutWebGl();

    const found = await message(element);

    expect(found.textContent).toContain(EN_GB_CATALOGUE["app.webgl.title"]);
    expect(found.textContent).toContain(EN_GB_CATALOGUE["app.webgl.advice"]);
    expect(element.querySelector("[data-map-host]")?.contains(found)).toBe(
      true,
    );
    expect(element.querySelector('[data-testid="engine-error"]')).toBeNull();
  });

  it("announces it assertively", async () => {
    const element = withoutWebGl();
    await message(element);

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="live-region-assertive"]')
          ?.textContent,
      ).toContain(EN_GB_CATALOGUE["app.webgl.title"]),
    );
  });
});
