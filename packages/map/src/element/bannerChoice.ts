// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceOffline,
  announceTileError,
  formatMessage,
  type MessageCatalogue,
} from "@mapcairn/core";
import type {
  BannerKind,
  BannersView,
  BasemapFailureView,
  MapController,
} from "../controller/types";
import type { LocateView } from "../tools";
import type { StatusMessageProps } from "../ui";
import { basemapFailureProps } from "./basemapFailureNotice";
import { engineNoticeProps } from "./engineNotice";
import type { ResolvedEngineNotice } from "./hostText";

/** What the banners of the bottom centre are chosen and worded from. */
export interface BannerInputs {
  readonly controller: MapController;
  readonly banners: BannersView;
  /** The one banner to draw, as the controller chose it. */
  readonly banner: BannerKind | null;
  /** The basemap that could not be drawn, if one failed. */
  readonly basemapFailure: BasemapFailureView | null;
  readonly locate: LocateView;
  /** The words, from the catalogue the map uses. */
  readonly messages: MessageCatalogue;
  /** Asks the basemap's tiles again. */
  readonly onRetryTiles: () => void;
  /**
   * Asks for everything that failed while the device was offline, or is
   * undefined when nothing did, which leaves "Try again" off the notice that
   * the device is back.
   */
  readonly onRetryEverything: (() => void) | undefined;
  /** The page's words for a map that cannot run, if it gave any. */
  readonly engineNotice: ResolvedEngineNotice | undefined;
  /** Says the notice's button was pressed. */
  readonly onNoticeAction: () => void;
  /** Where focus goes when a banner goes away with focus inside it: the map's own region. */
  readonly focusFallback: () => void;
}

/** The banner to draw: what it is given, and the key that remounts it when it is another banner. */
export interface Banner {
  /** Changes with the banner, so a different one starts afresh: its countdown, its announcement and its focus. */
  readonly key: string;
  readonly props: StatusMessageProps;
}

/**
 * The status banner of the bottom centre, or null: the notice for a map that
 * cannot run (in the page's words), the connection notice, the message about
 * a basemap, the tile error or the location error: the one the controller
 * says is leading, and none other. Each is a `StatusMessage`, which is a live
 * region itself, so it is announced as it shows and nothing here is sent to
 * the announcer too. "Try again" on the notice that the device is back asks
 * for everything that failed meanwhile: the basemap's tiles and the layers
 * that could not load for want of a network. The connection notice's key
 * includes whether it says offline or online, so the one replaces the other.
 */
export function bannerOf({
  controller,
  banners,
  banner: shown,
  basemapFailure,
  locate,
  messages,
  onRetryTiles,
  onRetryEverything,
  engineNotice,
  onNoticeAction,
  focusFallback,
}: BannerInputs): Banner | null {
  const { t } = messages;
  const dismissLabel = t("ui.dismiss", {});
  if (shown === "engine" && banners.engine && engineNotice) {
    return {
      key: "engine",
      props: engineNoticeProps({
        dismissLabel,
        focusFallback,
        notice: engineNotice,
        kind: banners.engine,
        onDismiss: controller.dismissEngineError,
        onAction: onNoticeAction,
      }),
    };
  }
  if (shown === "connection" && banners.connection !== null) {
    return {
      key: `connection-${banners.connection}`,
      props: {
        variant: "info",
        dismissLabel,
        focusFallback,
        "data-testid": "connection-notice",
        action:
          banners.connection === "online" && onRetryEverything
            ? {
                label: t("app.banner.tryAgain", {}),
                onClick: onRetryEverything,
              }
            : undefined,
        onDismiss: controller.dismissConnectionNotice,
        children:
          banners.connection === "offline"
            ? formatMessage(messages, announceOffline())
            : t("app.banner.online", {}),
      },
    };
  }
  if (shown === "tile") {
    return {
      key: "tile",
      props: {
        variant: "error",
        dismissLabel,
        focusFallback,
        "data-testid": "tile-error",
        action: { label: t("app.banner.retry", {}), onClick: onRetryTiles },
        onDismiss: controller.dismissTileError,
        children: formatMessage(messages, announceTileError()),
      },
    };
  }
  if (shown === "basemap" && basemapFailure) {
    return {
      key: "basemap",
      props: basemapFailureProps({
        failure: basemapFailure,
        messages,
        focusFallback,
        onGoBack: controller.goBackBasemap,
      }),
    };
  }
  if (shown === "locate") {
    return {
      key: "locate",
      props: {
        variant: "error",
        dismissLabel,
        focusFallback,
        "data-testid": "locate-error",
        // A blocked permission fails again at once until the person changes
        // it in the browser, which the message says, so no retry is offered.
        action:
          locate.error === "denied"
            ? undefined
            : { label: t("app.banner.tryAgain", {}), onClick: locate.locate },
        onDismiss: locate.cancel,
        children: locate.message,
      },
    };
  }
  return null;
}
