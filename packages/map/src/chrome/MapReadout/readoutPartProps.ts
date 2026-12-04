// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createReadoutContent } from "./readoutContent";
import type { ReadoutPartProps } from "./readoutPart";
import type { MapReadoutProps } from "./readoutProps";

/**
 * Makes what turns a readout's inputs into what its part sets the element from,
 * for one readout, which the owner keeps for as long as the readout lasts. The
 * content is the same object until a word or a figure changes, so the readout
 * does not draw again for an unchanged scale.
 */
export function createReadoutPartProps(): (
  props: MapReadoutProps,
) => ReadoutPartProps {
  const contentOf = createReadoutContent();
  return ({
    messages,
    landmarkName,
    adapter,
    view,
    hostElement,
    reducedMotion,
    units,
    latlng,
    showZoom,
    onCursorLeave,
  }) => ({
    // The adapter stays the same object while the view moves, so it is asked
    // each time: its answer is what changes.
    content: contentOf({
      messages,
      landmarkName,
      metresPerPixel: adapter?.metresPerPixel(view.center.lat) ?? null,
      units,
      latlng,
      zoom: showZoom ? view.zoom : undefined,
    }),
    view,
    hostElement,
    reducedMotion,
    onCursorLeave,
  });
}
