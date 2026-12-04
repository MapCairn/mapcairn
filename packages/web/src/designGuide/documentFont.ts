// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { checkFontGate, type FontGateResult } from "./fontGate";

/** Measures text with a 2D canvas, which needs no element on the page and no inline style. */
function measureWithCanvas(font: string, text: string): number | undefined {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) {
    return undefined;
  }
  context.font = font;
  return context.measureText(text).width;
}

/** Runs the font gate against this document's fonts. Browser only. */
export function checkDocumentFont(): Promise<FontGateResult> {
  if (!("fonts" in document)) {
    return Promise.resolve({
      loaded: false,
      reason: "This browser has no font loading API.",
    });
  }
  return checkFontGate({ fonts: document.fonts, measure: measureWithCanvas });
}
