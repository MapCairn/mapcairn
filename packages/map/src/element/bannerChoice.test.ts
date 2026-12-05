// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices, type LocationErrorKind } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { BannersView } from "../controller/types";
import { type BannerInputs, bannerOf } from "./bannerChoice";

const { messages } = createFakeServices();
const NO_BANNERS: BannersView = {
  engine: null,
  connection: null,
  tileError: false,
};

function inputs(
  shown: BannerInputs["banner"],
  more: Partial<BannerInputs> = {},
): BannerInputs {
  return {
    controller: {
      dismissConnectionNotice: vi.fn(),
      dismissEngineError: vi.fn(),
      dismissTileError: vi.fn(),
      goBackBasemap: vi.fn(),
    } as unknown as BannerInputs["controller"],
    banners: NO_BANNERS,
    banner: shown,
    basemapFailure: null,
    messages,
    onRetryTiles: vi.fn(),
    onRetryEverything: undefined,
    locate: {
      locate: vi.fn(),
      cancel: vi.fn(),
      message: "Location is off",
    } as unknown as BannerInputs["locate"],
    engineNotice: undefined,
    onNoticeAction: vi.fn(),
    focusFallback: vi.fn(),
    ...more,
  };
}

describe("bannerOf", () => {
  const located = (error: LocationErrorKind) =>
    ({
      locate: vi.fn(),
      cancel: vi.fn(),
      error,
      message: "Location failed",
    }) as unknown as BannerInputs["locate"];

  it.each(["timeout", "unavailable"] as const)(
    "offers Try again after a %s location",
    (kind) => {
      const locate = located(kind);
      const action = bannerOf(inputs("locate", { locate }))?.props.action;
      expect(action?.label).toBe("Try again");
      action?.onClick();
      expect(locate.locate).toHaveBeenCalledOnce();
    },
  );

  it("offers no retry for a blocked permission, which only the browser's settings can change", () => {
    const props = bannerOf(
      inputs("locate", { locate: located("denied") }),
    )?.props;
    expect(props?.action).toBeUndefined();
    expect(props?.children).toBe("Location failed");
  });

  it("draws no banner when the controller names none", () => {
    expect(bannerOf(inputs(null))).toBeNull();
  });

  it("draws the one the controller says is leading, as an alert for a failure and a status otherwise", () => {
    expect(bannerOf(inputs("tile"))?.props.variant).toBe("error");
    expect(
      bannerOf(
        inputs("connection", {
          banners: { ...NO_BANNERS, connection: "offline" },
        }),
      )?.props.variant,
    ).toBe("info");
  });

  it("keys the connection banner by what it says, so the one replaces the other", () => {
    const offline = bannerOf(
      inputs("connection", {
        banners: { ...NO_BANNERS, connection: "offline" },
      }),
    );
    const online = bannerOf(
      inputs("connection", {
        banners: { ...NO_BANNERS, connection: "online" },
      }),
    );

    expect(offline?.key).not.toBe(online?.key);
  });

  it("keys a banner differently from another, so one that goes and one that comes do not share a countdown", () => {
    const keys = [
      bannerOf(inputs("tile"))?.key,
      bannerOf(inputs("locate"))?.key,
      bannerOf(
        inputs("basemap", {
          basemapFailure: {
            id: "night",
            name: "Night",
            unavailable: false,
            stayed: false,
          },
        }),
      )?.key,
      bannerOf(
        inputs("engine", {
          banners: { ...NO_BANNERS, engine: "failed" },
          engineNotice: {
            failed: "Down",
            stopped: "Stopped",
            action: "Reload",
          },
        }),
      )?.key,
    ];

    expect(new Set(keys).size).toBe(4);
  });

  it("draws neither the engine notice without the page's words nor a basemap notice without a failure", () => {
    expect(
      bannerOf(
        inputs("engine", { banners: { ...NO_BANNERS, engine: "failed" } }),
      ),
    ).toBeNull();
    expect(bannerOf(inputs("basemap"))).toBeNull();
  });

  it("offers the page's button on the engine notice only when the page named one", () => {
    const onNoticeAction = vi.fn();
    const withButton = bannerOf(
      inputs("engine", {
        banners: { ...NO_BANNERS, engine: "stopped" },
        engineNotice: { failed: "Down", stopped: "Stopped", action: "Reload" },
        onNoticeAction,
      }),
    );
    const without = bannerOf(
      inputs("engine", {
        banners: { ...NO_BANNERS, engine: "stopped" },
        engineNotice: { failed: "Down", stopped: "Stopped", action: undefined },
      }),
    );

    expect(withButton?.props.children).toBe("Stopped");
    withButton?.props.action?.onClick();
    expect(onNoticeAction).toHaveBeenCalledOnce();
    expect(without?.props.action).toBeUndefined();
  });

  it("offers Try again on the online notice only when something failed meanwhile", () => {
    const onRetryEverything = vi.fn();
    const online = { ...NO_BANNERS, connection: "online" } as const;

    expect(
      bannerOf(inputs("connection", { banners: online }))?.props.action,
    ).toBeUndefined();
    expect(
      bannerOf(inputs("connection", { banners: online, onRetryEverything }))
        ?.props.action?.onClick,
    ).toBe(onRetryEverything);
  });
});
