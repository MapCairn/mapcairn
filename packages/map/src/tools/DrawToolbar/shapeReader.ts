// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  parseShapeFile,
  type ShapeImport,
  suggestWktAxisOrder,
  type WktAxisOrder,
} from "@mapcairn/core";

/**
 * What reading the text of a shape file came to: nothing read because the
 * file fits only the other WKT axis order (`suggested`), or the result of
 * reading it.
 */
export type ShapeReading =
  | { readonly kind: "other-order"; readonly suggested: WktAxisOrder }
  | { readonly kind: "read"; readonly result: ShapeImport };

/**
 * Reads the text of a GeoJSON, GPX, KML, CSV or WKT file in the given WKT
 * axis order. It is the only way into the readers from the draw session,
 * which loads this module when a file is first imported: a page whose host
 * gave the map no file opener never reads one, and a bundle does not
 * download the readers until a person imports a file.
 *
 * @param text The file's text.
 * @param order The WKT axis order to read it in.
 */
export function readShapeText(text: string, order: WktAxisOrder): ShapeReading {
  const suggested = suggestWktAxisOrder(text, order);
  if (suggested) {
    return { kind: "other-order", suggested };
  }
  return {
    kind: "read",
    result: parseShapeFile(text, { wktAxisOrder: order }),
  };
}
