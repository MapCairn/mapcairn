// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "./MapKey.css";
import type { MapKeyElement } from "./MapKeyElement";
import type { MapKeyContent } from "./mapKeyContent";

/** Props for {@link MapKey}. */
export interface MapKeyProps {
  /**
   * The words and rows of the key, for the layers that are on
   * (`mapKeyContent`), or null while none has a key. Hand over the same
   * object until a layer or a word changes, or the key draws again on every
   * commit.
   */
  readonly content: MapKeyContent | null;
  /** An id prefix that is unique on the page, for the ids the key's parts name each other by. */
  readonly idPrefix: string;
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
 *   The key is drawn by a private element (`MapKeyElement`); this part hands
 *   the element the words and rows it is given (`mapKeyContent`) with the
 *   chrome's viewport, the host's choice of how it starts and an id prefix
 *   that is unique on the page. The element is absent until the private
 *   elements have loaded.
 */
export function MapKey({
  content,
  idPrefix,
  viewport,
  defaultMinimised,
}: MapKeyProps) {
  const elements = useLoadedPrivateElements();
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
