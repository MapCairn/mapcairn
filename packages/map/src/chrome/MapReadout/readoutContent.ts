// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  computeScaleBar,
  formatLatLng,
  formatLocale,
  formatMessage,
  formatZoom,
  type LatLng,
  type MessageCatalogue,
  type UnitSystem,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";

/**
 * The widest the scale bar may be, in CSS pixels.
 *
 * @internal
 */
export const SCALE_BAR_MAX_WIDTH_PX = 96;

/** What the scale bar shows. */
export interface ScaleContent {
  /** The short label drawn over the line, such as "200 m". */
  readonly label: string;
  /** The name of the image, such as "Scale: 200 metres". */
  readonly spokenLabel: string;
  /** The line's length as a share of the widest bar. */
  readonly ratio: number;
}

/** The zoom level, as it is drawn and as it is read. */
export interface ZoomContent {
  /** The drawn "z 12.4". */
  readonly shown: string;
  /** What a screen reader and a copy of the text carry instead. */
  readonly spoken: string;
}

/** The line under the scale bar. At least one of the two is there. */
export interface CoordinatesContent {
  readonly position: string | null;
  readonly zoom: ZoomContent | null;
}

/** Everything the readout shows. */
export interface ReadoutContent {
  /** The name of the readout's landmark. */
  readonly landmarkName: string;
  /** The scale bar, or null while there is no map to measure. */
  readonly scale: ScaleContent | null;
  /** The position and zoom, or null to draw no line. */
  readonly coordinates: CoordinatesContent | null;
}

/** What {@link readoutContent} reads. */
export interface ReadoutContentInputs {
  readonly messages: MessageCatalogue;
  readonly landmarkName: string;
  /**
   * The map's resolution at the view centre, or null with no map. A globe and
   * a flat map share one scale there: MapLibre sizes the globe by
   * 1 / cos(centre latitude) for exactly that reason
   * (`getGlobeRadiusPixels`), so the bar needs no globe case.
   */
  readonly metresPerPixel: number | null;
  readonly units: UnitSystem;
  /** The position under the pointer, or null to leave it out. */
  readonly latlng: LatLng | null;
  /** The zoom level in the 256 px tile convention, or undefined to leave it out. */
  readonly zoom: number | undefined;
}

function scaleContent({
  messages,
  metresPerPixel,
  units,
}: ReadoutContentInputs): ScaleContent | null {
  if (metresPerPixel === null) {
    return null;
  }
  const bar = computeScaleBar({
    metresPerPixel,
    maxWidthPx: SCALE_BAR_MAX_WIDTH_PX,
    units,
    messages,
  });
  return {
    label: bar.label,
    spokenLabel: formatMessage(messages, bar.accessibleLabel),
    ratio: bar.widthPx / SCALE_BAR_MAX_WIDTH_PX,
  };
}

function zoomContent(
  messages: MessageCatalogue,
  zoom: number,
  afterPosition: boolean,
): ZoomContent {
  const level = formatZoom(zoom, formatLocale(messages));
  return {
    shown: messages.t("chrome.readout.zoomShort", { level }),
    spoken: messages.t(
      afterPosition
        ? "chrome.readout.zoomSpokenAfterPosition"
        : "chrome.readout.zoomSpoken",
      { level },
    ),
  };
}

function coordinatesContent({
  messages,
  latlng,
  zoom,
}: ReadoutContentInputs): CoordinatesContent | null {
  if (latlng === null && zoom === undefined) {
    return null;
  }
  return {
    position: latlng === null ? null : formatLatLng(latlng),
    zoom:
      zoom === undefined ? null : zoomContent(messages, zoom, latlng !== null),
  };
}

/** The words and figures of the bottom-start readout. */
export function readoutContent(inputs: ReadoutContentInputs): ReadoutContent {
  return {
    landmarkName: inputs.landmarkName,
    scale: scaleContent(inputs),
    coordinates: coordinatesContent(inputs),
  };
}

/**
 * Makes {@link readoutContent} for one readout, kept for as long as every
 * input is the same: a new object would draw the readout again on every commit.
 */
export function createReadoutContent(): (
  inputs: ReadoutContentInputs,
) => ReadoutContent {
  const memo = memoLast<ReadoutContent>();
  return (inputs) =>
    memo(
      [
        inputs.messages,
        inputs.landmarkName,
        inputs.metresPerPixel,
        inputs.units,
        inputs.latlng,
        inputs.zoom,
      ],
      () => readoutContent(inputs),
    );
}
