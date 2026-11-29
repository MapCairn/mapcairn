// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceOffline, announceTileError } from "@mapcairn/core";
import { useEffect } from "react";
import type {
  BannersView,
  BasemapFailureView,
  MapController,
} from "../controller/types";
import { useMap } from "../host";
import type { DataLayers } from "../layers";
import { useFormatMessage, useMessages } from "../services";
import type { UseLocate } from "../tools";
import { StatusMessage } from "../ui";
import { BasemapFailureNotice } from "./BasemapFailureNotice";

/** Tells the controller whether the map reports a tile that could not load. */
export function useReportTileError(controller: MapController): void {
  const { tileError } = useMap();
  useEffect(() => {
    controller.tileErrorChanged(tileError);
  }, [controller, tileError]);
}

/** Whether {@link MountedBanners} has anything to show. */
export function hasBanners({ connection, tileError }: BannersView): boolean {
  return connection !== null || tileError;
}

/** The status banners that can show in the bottom centre. */
type BannerKind = "locate" | "basemap" | "connection" | "tile";

/**
 * The one status banner to show now, of those that have something to say, or
 * null. Every banner stacks in the bottom centre and takes room from the end
 * stack, whose zoom buttons give way when that is short, so only one shows at
 * a time and the next takes its place when it goes. The order is the likelier
 * cause first: the connection notice, then what the map did about a basemap,
 * then the tile error, then the location error, which the announcer has
 * already said and which an offline device explains.
 */
function leadingBanner(
  { connection, tileError }: BannersView,
  locateFailed: boolean,
  basemapFailed: boolean,
): BannerKind | null {
  if (connection !== null) {
    return "connection";
  }
  if (basemapFailed) {
    return "basemap";
  }
  if (tileError) {
    return "tile";
  }
  return locateFailed ? "locate" : null;
}

/** What {@link MountedBanners} reads and changes. */
export interface MountedBannersProps {
  readonly controller: MapController;
  readonly banners: BannersView;
  /** The basemap that could not be drawn, if one failed. */
  readonly basemapFailure: BasemapFailureView | null;
  readonly locate: UseLocate;
  readonly layers: DataLayers;
}

/**
 * The status banners of the bottom centre: the connection notice, the message
 * about a basemap, the tile error and the location error, one at a time as
 * {@link leadingBanner} chooses. Each is a `StatusMessage`, which is a live
 * region itself, so nothing here is sent to the announcer too. "Try again" on
 * the notice that the device is back asks for everything that failed
 * meanwhile: the basemap's tiles and the layers that could not load for want
 * of a network.
 */
export function MountedBanners({
  controller,
  banners,
  basemapFailure,
  locate,
  layers,
}: MountedBannersProps) {
  const map = useMap();
  const messages = useMessages();
  const format = useFormatMessage();
  const { t } = messages;
  const shown = leadingBanner(
    banners,
    locate.state === "error",
    basemapFailure !== null,
  );
  const failedLayers = layers.layers.filter(
    ({ status }) => status.kind === "error" && status.error === "network",
  );
  const hasFailures = map.tileError || failedLayers.length > 0;
  const retryEverything = () => {
    map.retry();
    for (const { definition } of failedLayers) {
      layers.retry(definition.id);
    }
    controller.dismissConnectionNotice();
  };
  return (
    <>
      {shown === "connection" && banners.connection !== null ? (
        <StatusMessage
          key={banners.connection}
          variant="info"
          data-testid="connection-notice"
          action={
            banners.connection === "online" && hasFailures
              ? {
                  label: t("app.banner.tryAgain", {}),
                  onClick: retryEverything,
                }
              : undefined
          }
          onDismiss={controller.dismissConnectionNotice}
        >
          {banners.connection === "offline"
            ? format(announceOffline())
            : t("app.banner.online", {})}
        </StatusMessage>
      ) : null}
      {shown === "tile" ? (
        <StatusMessage
          variant="error"
          data-testid="tile-error"
          action={{ label: t("app.banner.retry", {}), onClick: map.retry }}
          onDismiss={controller.dismissTileError}
        >
          {format(announceTileError())}
        </StatusMessage>
      ) : null}
      {shown === "basemap" && basemapFailure ? (
        <BasemapFailureNotice
          failure={basemapFailure}
          onGoBack={controller.goBackBasemap}
        />
      ) : null}
      {shown === "locate" ? (
        <StatusMessage
          variant="error"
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
