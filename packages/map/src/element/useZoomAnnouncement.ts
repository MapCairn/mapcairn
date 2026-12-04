// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useState } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import type { MapContextValue } from "../host";
import { useAnnounce } from "../ui";
import {
  createZoomAnnouncement,
  ZOOM_ANNOUNCE_DELAY_MS,
} from "./zoomAnnouncement";

export { ZOOM_ANNOUNCE_DELAY_MS };

/**
 * {@link createZoomAnnouncement} for a React reader: announces the settled
 * zoom after every zoom the person makes, through the returned function (the
 * zoom buttons) and through `map.onUserZoom` (the zoom keys and the engine's
 * own gestures). Deletable once its callers are not React.
 */
export function useZoomAnnouncement(
  map: Pick<MapContextValue, "view" | "onUserZoom">,
): () => void {
  const announce = useAnnounce();
  const zoom = map.view.zoom;
  const zoomRef = useLatestRef(zoom);
  const announceRef = useLatestRef(announce);
  const [announcement] = useState(() =>
    createZoomAnnouncement(
      (message) => announceRef.current(message),
      () => zoomRef.current,
    ),
  );
  const { request, zoomChanged, dispose } = announcement;

  useEffect(() => map.onUserZoom(request), [map.onUserZoom, request]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the zoom is the trigger; the announcement reads it through a ref.
  useEffect(() => zoomChanged(), [zoom, zoomChanged]);

  useEffect(() => dispose, [dispose]);

  return request;
}
