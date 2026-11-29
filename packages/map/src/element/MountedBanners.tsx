// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceOffline, announceTileError } from "@mapcairn/core";
import { useEffect } from "react";
import type { BannersView, MapController } from "../controller/types";
import { useMap } from "../host";
import type { DataLayers } from "../layers";
import { useFormatMessage, useMessages } from "../services";
import { StatusMessage } from "../ui";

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

/** What {@link MountedBanners} reads and changes. */
export interface MountedBannersProps {
  readonly controller: MapController;
  readonly banners: BannersView;
  readonly layers: DataLayers;
}

/**
 * The connection notice and the tile error, as the controller decides them.
 * Each is a `StatusMessage`, which is a live region itself, so nothing here is
 * sent to the announcer too. "Try again" on the notice that the device is back
 * asks for everything that failed meanwhile: the basemap's tiles and the layers
 * that could not load for want of a network.
 */
export function MountedBanners({
  controller,
  banners,
  layers,
}: MountedBannersProps) {
  const map = useMap();
  const messages = useMessages();
  const format = useFormatMessage();
  const { t } = messages;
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
      {banners.connection === null ? null : (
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
      )}
      {banners.tileError ? (
        <StatusMessage
          variant="error"
          data-testid="tile-error"
          action={{ label: t("app.banner.retry", {}), onClick: map.retry }}
          onDismiss={controller.dismissTileError}
        >
          {format(announceTileError())}
        </StatusMessage>
      ) : null}
    </>
  );
}
