// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DEFAULT_MARKER_RADIUS,
  formatMessage,
  type MessageCatalog,
} from "@mapcairn/core";
import type { DataLayerState } from "./dataLayers";
import { type GlyphSpec, legendGlyphSpec } from "./glyphSpec";
import { type MapKeyBlock, mapKeyBlocks } from "./mapKeyBlocks";

/** How many layers' glyphs the minimized chip shows; the count says the rest. */
export const MAP_KEY_STRIP_LIMIT = 3;

/** What the map key says about one layer that is on. */
export interface MapKeyBlockContent {
  /** The layer's id, which names the block's test id. */
  readonly id: string;
  /** The layer's name, as the block's heading. */
  readonly name: string;
  /** The words for the time the layer is set to, or null when it has no time. */
  readonly when: string | null;
  /** The key list's accessible name, such as `Key for Earthquakes`. */
  readonly label: string;
  /** The key's rows. Never empty. */
  readonly entries: MapKeyBlock["entries"];
}

/** Every word and row the map key draws. */
export interface MapKeyContent {
  /** The heading of the key, open or minimized. */
  readonly title: string;
  /** The toggle's accessible name, which starts with the words the chip shows. */
  readonly toggleLabel: string;
  /** The words on the minimized chip. */
  readonly chipText: string;
  /** The open body's name, given only while it scrolls. */
  readonly scrollingLabel: string;
  /** One block for each layer that is on and has a key. Never empty. */
  readonly blocks: readonly MapKeyBlockContent[];
  /**
   * The first row of each of the first blocks, for the minimized chip. A block
   * whose first row is words only has no glyph, so it adds none.
   */
  readonly strip: readonly GlyphSpec[];
}

function blockContent(
  block: MapKeyBlock,
  catalog: MessageCatalog,
): MapKeyBlockContent {
  const { id, name, chosenTime, entries } = block;
  return {
    id,
    name,
    when: chosenTime
      ? catalog.t("layers.key.showing", {
          time: formatMessage(catalog, chosenTime),
        })
      : null,
    label: catalog.t("layers.key.nameKey", { name }),
    entries,
  };
}

/**
 * What the key to the layers that are on says, or null while no layer that is
 * on has a key, so there is nothing to draw. Plain, so the words and rows are
 * decided and tested apart from the element that draws them.
 */
export function mapKeyContent(
  layers: readonly DataLayerState[],
  catalog: MessageCatalog,
): MapKeyContent | null {
  const blocks = mapKeyBlocks(layers, catalog);
  if (blocks.length === 0) {
    return null;
  }
  const count = blocks.length;
  return {
    title: catalog.t("layers.key.title", {}),
    toggleLabel: catalog.plural("layers.key.toggle", { count }),
    chipText: catalog.plural("layers.key.chip", { count }),
    scrollingLabel: catalog.t("layers.key.scrolling", {}),
    blocks: blocks.map((block) => blockContent(block, catalog)),
    strip: blocks
      .slice(0, MAP_KEY_STRIP_LIMIT)
      .flatMap(({ entries: [first] }) => {
        const radius = Math.min(first.radius, DEFAULT_MARKER_RADIUS);
        const glyph = legendGlyphSpec({ ...first, radius });
        return glyph === null ? [] : [glyph];
      }),
  };
}
