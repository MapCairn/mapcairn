// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceOffline, announceTileError } from "@mapcairn/core";
import { useEffect } from "react";
import type { BannersView, MapController } from "../controller/types";
import { useMap } from "../host";
import type { DataLayers } from "../layers";
import { useFormatMessage, useMessages } from "../services";
import { StatusMessage } from "../ui";
import { EngineNotice } from "./EngineNotice";
import type { ResolvedEngineNotice } from "./hostText";

/** Tells the controller whether the map reports a tile that could not load. */
export function useReportTileError(controller: MapController): void {
  const { tileError } = useMap();
  useEffect(() => {
    controller.tileErrorChanged(tileError);
  }, [controller, tileError]);
}

/**
 * Tells the controller why the map cannot run, when the page worded a notice
 * for it. Without one it reports none, so no empty banner row is drawn.
 */
export function useReportEngineError(
  controller: MapController,
  worded: boolean,
): void {
  const { error } = useMap();
  const reason = worded ? (error?.reason ?? null) : null;
  useEffect(() => {
    controller.engineErrorChanged(reason);
  }, [controller, reason]);
}

/** Whether {@link MountedBanners} has anything to show. */
export function hasBanners({
  connection,
  tileError,
  engine,
}: BannersView): boolean {
  return connection !== null || tileError || engine !== null;
}

/** What {@link MountedBanners} reads and changes. */
export interface MountedBannersProps {
  readonly controller: MapController;
  readonly banners: BannersView;
  readonly layers: DataLayers;
  /** The page's words for a map that cannot run, if it gave any. */
  readonly engineNotice: ResolvedEngineNotice | undefined;
  /** Says the notice's button was pressed. */
  readonly onNoticeAction: () => void;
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
  engineNotice,
  onNoticeAction,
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
      {banners.engine && engineNotice ? (
        <EngineNotice
          notice={engineNotice}
          kind={banners.engine}
          onDismiss={controller.dismissEngineError}
          onAction={onNoticeAction}
        />
      ) : null}
    </>
  );
}
