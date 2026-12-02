// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect } from "react";
import type { MapController } from "../controller/types";
import { useMap } from "../host";

/** Tells the controller whether the map reports a tile that could not load. */
export function useReportTileError(controller: MapController): void {
  const { tileError } = useMap();
  useEffect(() => {
    controller.tileErrorChanged(tileError);
  }, [controller, tileError]);
}

/** Tells the controller whether Locate me has failed, so it can rank its error with the other banners. */
export function useReportLocateError(
  controller: MapController,
  failed: boolean,
): void {
  useEffect(() => {
    controller.locateErrorChanged(failed);
  }, [controller, failed]);
}

/**
 * Tells the controller why the map cannot run, when the page worded a notice
 * for it. Without one it reports none, so no empty banner is drawn.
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
