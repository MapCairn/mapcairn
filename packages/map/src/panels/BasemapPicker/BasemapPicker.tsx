// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { announceBasemap } from "@mapcairn/core";
import { useId, useMemo } from "react";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import {
  useBasemapAvailability,
  useBasemaps,
  useMessages,
  useResolveText,
} from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import { elementHost } from "../Section/Section.css";
import type { BasemapPickerElement } from "./BasemapPickerElement";
import { basemapPickerContent } from "./basemapPickerContent";

/** Props for {@link BasemapPicker}. */
export interface BasemapPickerProps {
  /**
   * The chosen basemap id. An id that names no basemap on offer is shown as
   * the default basemap.
   */
  readonly value: string;
  /**
   * Called with the id of the tile the user pressed. Pressing the tile that
   * is already shown calls it too, because a host whose default follows the
   * theme takes that as the person choosing it, so it stays when the theme
   * changes.
   */
  readonly onChange: (id: string) => void;
}

/**
 * Chooses the basemap: a three-across grid of previews as a radio group, one
 * tile for each basemap the host offers (`useBasemaps`).
 *
 * Each tile is a native radio input, visually hidden and drawn through its
 * label. Native radios give one tab stop for the group, arrow keys that move
 * and select in one step (wrapping at the ends and following the writing
 * direction) and the radio role in every screen reader, with no script. The
 * selected tile has an accent outline and a check badge, so selection never
 * relies on colour. A preview that fails to load gives way to the basemap's
 * swatch, as a basemap with no preview does, with the name still visible. The
 * picker never follows the interface theme itself: a host's dark basemap is
 * an ordinary choice, as the others are, and what shows as chosen is the
 * `value` the host passes.
 *
 * @remarks For a basemap that has no preview image, no preview is requested:
 *   the tile shows the same frame with a plain colour swatch, the basemap's own
 *   `swatch` colour or else the light default's land colour.
 *
 *   A basemap marked unavailable (`useBasemapAvailability`, which the host
 *   sets when every tile of it failed) has the words "Not available right
 *   now" inside its label, so they are part of the radio's name, and its
 *   radio is natively disabled, so the arrow keys skip it, unless it is the
 *   chosen one. While any basemap is marked, a "Try again" button under the
 *   group clears every mark, so the map judges a basemap again when it is
 *   chosen, and moves focus to the chosen radio, because the button goes.
 *
 *   The picker is drawn by a private element (`BasemapPickerElement`); this
 *   part looks every word up (`basemapPickerContent`), announces a choice and
 *   hands the element its content and callbacks.
 */
export function BasemapPicker({ value, onChange }: BasemapPickerProps) {
  const groupName = useId();
  const announce = useAnnounce();
  const catalogue = useBasemaps();
  const messages = useMessages();
  const resolve = useResolveText();
  const { unavailable, clear } = useBasemapAvailability();
  const elements = useLoadedPrivateElements();
  // A new object would draw the picker again on every commit, so the content
  // is rebuilt only when what it is made of changes.
  const content = useMemo(
    () => basemapPickerContent(messages, catalogue, value, unavailable),
    [messages, catalogue, value, unavailable],
  );

  const choose = (id: string) => {
    announce(announceBasemap(resolve(catalogue.resolve(id).name)));
    onChange(id);
  };

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<BasemapPickerElement>
      tag={elements.value.basemap}
      className={elementHost}
      configure={(picker) => {
        picker.groupName = groupName;
        picker.content = content;
        picker.choose = choose;
        picker.keep = onChange;
        picker.retry = () => clear();
      }}
    />
  );
}
