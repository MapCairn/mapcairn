// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FAKE_RASTER_BASEMAP,
  MapEngineError,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CannotStartInputs, createCannotStart } from "./cannotStart";

const english = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);
const afrikaans = createMessageCatalogue(
  "af",
  {
    ...EN_GB_CATALOGUE,
    "app.banner.engineFailed": "Die kaart kon nie begin nie.",
  },
  EN_GB_CATALOGUE,
);
const NOTICE = EN_GB_CATALOGUE["app.banner.engineFailed"];

afterEach(() => {
  document.body.replaceChildren();
});

function setup(overrides: Partial<CannotStartInputs> = {}) {
  const parent = document.body.appendChild(document.createElement("div"));
  const after = parent.appendChild(document.createElement("i"));
  const onEngineError = vi.fn();
  const announce = vi.fn();
  const notice = createCannotStart({
    parent,
    before: after,
    mainLandmark: false,
    basemap: FAKE_RASTER_BASEMAP,
    onEngineError,
    id: undefined,
    testId: undefined,
    label: undefined,
    messages: english,
    announce,
    ...overrides,
  });
  return { parent, after, notice, onEngineError, announce };
}

describe("the notice for a map that could not start", () => {
  it("draws the words in a focusable region named as the map is, in front of the node it is given", () => {
    const { parent, after } = setup({ id: "map", testId: "host" });

    const region = parent.querySelector<HTMLElement>("[data-map-host]");
    expect(region?.textContent).toBe(NOTICE);
    expect(region?.id).toBe("map");
    expect(region?.dataset.testid).toBe("host");
    expect(region?.getAttribute("aria-label")).toBe("Map");
    expect(region?.tabIndex).toBe(-1);
    expect(region?.dataset.state).toBe("error");
    expect(region?.nextSibling).toBe(after);
  });

  it("holds no live region of its own, because the words are announced through the announcer", () => {
    const { parent } = setup();

    expect(
      parent.querySelector('[aria-live], [role="alert"], [role="status"]'),
    ).toBeNull();
  });

  it("names the region with the map's label", () => {
    const { parent } = setup({ label: "Pine" });

    expect(
      parent.querySelector("[data-map-host]")?.getAttribute("aria-label"),
    ).toBe("Map (Pine)");
  });

  it("tells the caller once, with an interface-load-failed error that is not about the basemap", () => {
    const { onEngineError } = setup();

    expect(onEngineError).toHaveBeenCalledOnce();
    const [error, basemap] = onEngineError.mock.calls[0] ?? [];
    expect(error).toBeInstanceOf(MapEngineError);
    expect(error).toMatchObject({ reason: "interface-load-failed" });
    expect(basemap).toBe(FAKE_RASTER_BASEMAP);
  });

  it("is in the page when the caller is told, so what the caller changes is drawn with it", () => {
    let present = false;
    setup({
      onEngineError: () => {
        present = document.querySelector("[data-map-host]") !== null;
      },
    });

    expect(present).toBe(true);
  });

  it("says the notice once, assertively, and again only when the words change", () => {
    const { announce, notice } = setup();
    notice.update(english);
    expect(announce).toHaveBeenCalledExactlyOnceWith(NOTICE, {
      priority: "assertive",
    });

    notice.update(afrikaans);
    expect(announce).toHaveBeenLastCalledWith("Die kaart kon nie begin nie.", {
      priority: "assertive",
    });
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it("is wrapped in the page's main landmark when asked, and in none otherwise", () => {
    const wrapped = setup({ mainLandmark: true });
    expect(
      wrapped.parent.querySelector("[data-map-host]")?.parentElement?.tagName,
    ).toBe("MAIN");
    document.body.replaceChildren();

    const bare = setup();
    expect(bare.parent.querySelector("main")).toBeNull();
  });

  it("takes everything it drew out of the page when it is destroyed, inside its landmark too", () => {
    const wrapped = setup({ mainLandmark: true });
    wrapped.notice.destroy();
    expect(wrapped.parent.querySelector("main, [data-map-host]")).toBeNull();

    const bare = setup();
    bare.notice.destroy();
    expect(bare.parent.querySelector("[data-map-host]")).toBeNull();
  });
});
