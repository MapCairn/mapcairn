// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useLayoutEffect, useRef } from "react";
import type { MapRegion } from "../host/mapRegion";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useMessages } from "../services";
import { useAnnounce } from "../ui";
import {
  createRegionContent,
  type RegionContent,
  type RegionContentInputs,
} from "./regionContent";

/** Props for {@link MapRegionContent}. */
export interface MapRegionContentProps {
  /** The region the content is drawn in. */
  readonly region: MapRegion;
  /** What the content is told: the catalogue and the announcer are added here. */
  readonly inputs: Omit<RegionContentInputs, "messages" | "announce">;
}

/**
 * Keeps what the map region holds besides the engine (`createRegionContent`)
 * for a React owner: the catalogue and the announcer it reads from context,
 * and everything else it is given, handed over after each commit. It draws
 * nothing itself. Put it where the chrome is, which is inside the map context,
 * and after the region's box, so the region is in the page when it starts.
 */
export function MapRegionContent({ region, inputs }: MapRegionContentProps) {
  const messages = useMessages();
  const announce = useAnnounce();
  const elements = useLoadedPrivateElements();
  const content = useRef<RegionContent | null>(null);
  const madeThisCommit = useRef(false);
  const latest = { ...inputs, messages, announce };
  const tags = elements.status === "ready" ? elements.value : null;

  // A layout effect, so the content is connected before the region's engine
  // starts (`MapView` starts it in a passive effect).
  // biome-ignore lint/correctness/useExhaustiveDependencies: what it is told is handed over by the effect below, after every commit
  useLayoutEffect(() => {
    if (!tags) {
      return;
    }
    const made = createRegionContent(region, tags, latest);
    content.current = made;
    madeThisCommit.current = true;
    return () => {
      content.current = null;
      made.destroy();
    };
  }, [region, tags]);

  useLayoutEffect(() => {
    if (madeThisCommit.current) {
      // It was made with these inputs a moment ago.
      madeThisCommit.current = false;
      return;
    }
    content.current?.update(latest);
  });

  return null;
}
