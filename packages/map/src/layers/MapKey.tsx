// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useId, useMemo } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useMessages } from "../services";
import { elementHost } from "./MapKey.css";
import type { MapKeyElement } from "./MapKeyElement";
import { mapKeyContent } from "./mapKeyContent";
import type { DataLayers } from "./useDataLayers";

/** Props for {@link MapKey}. */
export interface MapKeyProps {
  /** The layers state, whose enabled layers the key lists. */
  readonly layers: DataLayers;
  /** The size of the chrome, in CSS pixels, which decides how the key starts. */
  readonly viewport: { readonly width: number; readonly height: number };
  /**
   * Whether the key starts minimised. Left out, a phone in either orientation
   * starts it minimised (the viewport is narrower than the bottom sheet's
   * width or shorter than the side panel's height threshold) and a larger
   * screen starts it open. It is decided when the key first appears, so
   * turning the phone does not change it, and the person's own choice
   * replaces it from then on.
   */
  readonly defaultMinimised?: boolean;
}

/**
 * The key to the layers that are on, for the map itself: a panel named "Map
 * key" with one block for each layer that has a key, so a person can read
 * what the colours and shapes mean without opening the Layers section. It
 * draws the same rows the section does. It minimises to a chip that shows a
 * strip of glyphs and how many layers it covers, and renders nothing while no
 * layer that is on has a key.
 *
 * @remarks Put it in `MapChrome`'s `mapKey` slot, which keeps it clear of the
 *   other floating elements and caps its height. The minimised state is held
 *   in memory, so it lasts for the visit but not a reload. The button's name
 *   is "Key, 3 layers" open and minimised, and `aria-expanded` says which.
 *   The key is drawn by a private element (`MapKeyElement`); this part looks
 *   up the words (`mapKeyContent`) and hands the element them with the
 *   chrome's viewport, the host's choice of how it starts and an id prefix
 *   that is unique on the page. The element is absent until the private
 *   elements have loaded.
 */
export function MapKey({ layers, viewport, defaultMinimised }: MapKeyProps) {
  const idPrefix = useId();
  const messages = useMessages();
  const elements = useLoadedPrivateElements();
  // A new object would draw the key again on every commit, so the words are
  // rebuilt only when the layers or the catalogue change.
  const content = useMemo(
    () => mapKeyContent(layers.layers, messages),
    [layers.layers, messages],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<MapKeyElement>
      tag={elements.value.mapKey}
      className={elementHost}
      configure={(key) => {
        key.content = content;
        key.viewport = viewport;
        key.defaultMinimised = defaultMinimised;
        key.idPrefix = idPrefix;
      }}
    />
  );
}
