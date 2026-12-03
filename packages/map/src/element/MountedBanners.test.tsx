// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceOffline,
  announceTileError,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  formatMessage,
} from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BannersView } from "../controller/types";
import { type HeldFrames, holdFrames } from "../frameTestHarness";
import { privateElements } from "../lit/privateElements";
import { MountedBanners, type MountedBannersProps } from "./MountedBanners";

/**
 * The banners are a view of what they are given: nothing here is wrapped in the
 * services, the map's context or a chrome, so a banner that read one would
 * throw or word itself differently.
 */
const messages = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);
const NO_BANNERS: BannersView = {
  engine: null,
  connection: null,
  tileError: false,
};

let frames: HeldFrames;

beforeEach(async () => {
  await privateElements.define();
  frames = holdFrames();
});

afterEach(() => {
  frames.restore();
});

function banners(
  shown: MountedBannersProps["banner"],
  more: Partial<MountedBannersProps> = {},
): MountedBannersProps {
  return {
    controller: {
      dismissConnectionNotice: vi.fn(),
      dismissEngineError: vi.fn(),
      dismissTileError: vi.fn(),
      goBackBasemap: vi.fn(),
    } as unknown as MountedBannersProps["controller"],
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
    } as unknown as MountedBannersProps["locate"],
    engineNotice: undefined,
    onNoticeAction: vi.fn(),
    focusFallback: vi.fn(),
    ...more,
  };
}

async function drawn() {
  await act(async () => {
    frames.step();
    frames.step();
    await Promise.resolve();
  });
}

describe("MountedBanners", () => {
  it("words the offline notice from the catalogue it is given", async () => {
    render(
      <MountedBanners
        {...banners("connection", {
          banners: { ...NO_BANNERS, connection: "offline" },
        })}
      />,
    );
    await drawn();
    expect(
      screen.getByText(formatMessage(messages, announceOffline())),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("offers Try again on the online notice only when something failed meanwhile", async () => {
    const onRetryEverything = vi.fn();
    render(
      <MountedBanners
        {...banners("connection", {
          banners: { ...NO_BANNERS, connection: "online" },
          onRetryEverything,
        })}
      />,
    );
    await drawn();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetryEverything).toHaveBeenCalledTimes(1);
  });

  it("leaves Try again off the online notice when nothing failed", async () => {
    render(
      <MountedBanners
        {...banners("connection", {
          banners: { ...NO_BANNERS, connection: "online" },
        })}
      />,
    );
    await drawn();
    expect(screen.getByText("You are back online.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("retries the tiles from the tile error", async () => {
    const props = banners("tile");
    render(<MountedBanners {...props} />);
    await drawn();
    expect(
      screen.getByText(formatMessage(messages, announceTileError())),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(props.onRetryTiles).toHaveBeenCalledTimes(1);
  });

  it("names the basemap that is unavailable and goes back to the one the map kept", async () => {
    const props = banners("basemap", {
      basemapFailure: {
        id: "night",
        name: "Night map",
        unavailable: true,
        stayed: false,
      },
    });
    render(<MountedBanners {...props} />);
    await drawn();
    expect(screen.getByText(/Night map/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Use previous basemap" }),
    );
    expect(props.controller.goBackBasemap).toHaveBeenCalledTimes(1);
  });
});

describe("what every banner is given for its Dismiss button and its focus", () => {
  const afrikaans = createMessageCatalogue(
    "af",
    { ...EN_GB_CATALOGUE, "ui.dismiss": "Maak toe" },
    EN_GB_CATALOGUE,
  );
  const kinds: readonly (readonly [string, Partial<MountedBannersProps>])[] = [
    ["engine", { banners: { ...NO_BANNERS, engine: "failed" } }],
    ["connection", { banners: { ...NO_BANNERS, connection: "offline" } }],
    ["tile", {}],
    [
      "basemap",
      {
        basemapFailure: {
          id: "night",
          name: "Night map",
          unavailable: false,
          stayed: false,
        },
      },
    ],
    ["locate", {}],
  ];

  it.each(kinds)(
    "names the %s banner's button from the catalogue and gives focus to the stop it is given when it goes away",
    async (kind, more) => {
      const props = banners(kind as MountedBannersProps["banner"], {
        messages: afrikaans,
        engineNotice: { failed: "Down", stopped: "Stopped", action: undefined },
        ...more,
      });
      const view = render(<MountedBanners {...props} />);
      await drawn();
      const dismiss = screen.getByRole("button", { name: "Maak toe" });
      dismiss.focus();

      view.rerender(<MountedBanners {...props} banner={null} />);
      await act(async () => {
        await Promise.resolve();
      });

      expect(props.focusFallback).toHaveBeenCalledTimes(1);
    },
  );
});
