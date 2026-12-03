// SPDX-License-Identifier: AGPL-3.0-only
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
import type { UseLocate } from "../tools";
import { StatusMessage } from "../ui";
import { BasemapFailureNotice } from "./BasemapFailureNotice";
import { EngineNotice } from "./EngineNotice";
import type { ResolvedEngineNotice } from "./hostText";

/** What {@link MountedBanners} reads and changes. */
export interface MountedBannersProps {
  readonly controller: MapController;
  readonly banners: BannersView;
  /** The one banner to draw, as the controller chose it. */
  readonly banner: BannerKind | null;
  /** The basemap that could not be drawn, if one failed. */
  readonly basemapFailure: BasemapFailureView | null;
  readonly locate: UseLocate;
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

/**
 * The status banners of the bottom centre: the notice for a map that cannot
 * run (in the page's words), the connection notice, the message
 * about a basemap, the tile error and the location error: the one the
 * controller says is leading, and none other. Each is a `StatusMessage`, which
 * is a live region itself, so it is announced as it shows and nothing here is
 * sent to the announcer too. "Try again" on
 * the notice that the device is back asks for everything that failed
 * meanwhile: the basemap's tiles and the layers that could not load for want
 * of a network.
 */
export function MountedBanners({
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
}: MountedBannersProps) {
  const { t } = messages;
  const dismissLabel = t("ui.dismiss", {});
  return (
    <>
      {shown === "engine" && banners.engine && engineNotice ? (
        <EngineNotice
          dismissLabel={dismissLabel}
          focusFallback={focusFallback}
          notice={engineNotice}
          kind={banners.engine}
          onDismiss={controller.dismissEngineError}
          onAction={onNoticeAction}
        />
      ) : null}
      {shown === "connection" && banners.connection !== null ? (
        <StatusMessage
          key={banners.connection}
          variant="info"
          dismissLabel={dismissLabel}
          focusFallback={focusFallback}
          data-testid="connection-notice"
          action={
            banners.connection === "online" && onRetryEverything
              ? {
                  label: t("app.banner.tryAgain", {}),
                  onClick: onRetryEverything,
                }
              : undefined
          }
          onDismiss={controller.dismissConnectionNotice}
        >
          {banners.connection === "offline"
            ? formatMessage(messages, announceOffline())
            : t("app.banner.online", {})}
        </StatusMessage>
      ) : null}
      {shown === "tile" ? (
        <StatusMessage
          variant="error"
          dismissLabel={dismissLabel}
          focusFallback={focusFallback}
          data-testid="tile-error"
          action={{ label: t("app.banner.retry", {}), onClick: onRetryTiles }}
          onDismiss={controller.dismissTileError}
        >
          {formatMessage(messages, announceTileError())}
        </StatusMessage>
      ) : null}
      {shown === "basemap" && basemapFailure ? (
        <BasemapFailureNotice
          failure={basemapFailure}
          messages={messages}
          focusFallback={focusFallback}
          onGoBack={controller.goBackBasemap}
        />
      ) : null}
      {shown === "locate" ? (
        <StatusMessage
          variant="error"
          dismissLabel={dismissLabel}
          focusFallback={focusFallback}
          data-testid="locate-error"
          action={{
            label: t("app.banner.tryAgain", {}),
            onClick: locate.locate,
          }}
          onDismiss={locate.cancel}
        >
          {locate.message}
        </StatusMessage>
      ) : null}
    </>
  );
}
