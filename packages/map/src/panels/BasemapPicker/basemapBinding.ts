// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceBasemap,
  announceProjection,
  type BasemapCatalogue,
  type MapProjection,
  resolveText,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { PartBinding } from "../SheetContent/partBinding";
import type { BasemapPickerElement } from "./BasemapPickerElement";
import {
  type BasemapPickerContent,
  basemapPickerContent,
} from "./basemapPickerContent";

/** What the basemap picker is drawn from. */
export interface BasemapInputs {
  /** The basemaps on offer. */
  readonly catalogue: BasemapCatalogue;
  /**
   * The chosen basemap id. An id that names no basemap on offer is shown as
   * the default basemap.
   */
  readonly value: string;
  /** The basemaps marked unavailable, because every tile of one failed. */
  readonly unavailable: ReadonlySet<string>;
  /**
   * Called with the id of the tile the person pressed. Pressing the tile that
   * is already shown calls it too, because a host whose default follows the
   * theme takes that as the person choosing it, so it stays when the theme
   * changes.
   */
  readonly onChange: (id: string) => void;
  /** Clears every unavailable mark. */
  readonly clearUnavailable: () => void;
  /** The chosen map shape, flat or globe. */
  readonly projection: MapProjection;
  /** Stores the map shape a person picked. */
  readonly setProjection: (projection: MapProjection) => void;
}

/** Hands the picker its words, tiles and map shape, and announces a choice before reporting it. */
export function createBasemapBinding(): PartBinding<
  BasemapPickerElement,
  BasemapInputs
> {
  const memo = memoLast<BasemapPickerContent>();
  return {
    draw(picker, inputs, { headingId, messages, announce }) {
      const { catalogue, value, unavailable, onChange } = inputs;
      picker.headingId = headingId;
      picker.groupName = `${headingId}-group`;
      picker.content = memo([messages, catalogue, value, unavailable], () =>
        basemapPickerContent(messages, catalogue, value, unavailable),
      );
      picker.choose = (id) => {
        announce(
          announceBasemap(resolveText(messages, catalogue.resolve(id).name)),
        );
        onChange(id);
      };
      picker.keep = onChange;
      picker.retry = () => inputs.clearUnavailable();
      picker.projection = inputs.projection;
      picker.setProjection = (projection) => {
        inputs.setProjection(projection);
        announce(announceProjection(projection));
      };
    },
  };
}
