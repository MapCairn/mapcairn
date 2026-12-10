// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** A sample drawn with the ring, so the page shows what the interface draws. */
function ringSample(): HTMLElement {
  const element = make("span", styles.focusSample, "Focused control");
  element.dataset.sample = "";
  return element;
}

/** The focus ring page: the two-tone ring and its widths. */
export function focusPage(): HTMLElement {
  const { focusWidth, focusWidthContrastMore } = tokenValues;
  return page(
    "Focus ring",
    "Every interactive element draws this ring on keyboard focus: an outline in the ring colour over a shadow in the surface colour, so it shows on any map and in forced colours.",
    section("Sample", make("div", styles.grid, ringSample())),
    section(
      "Widths",
      dataTable({
        caption: "Ring widths",
        headers: ["Part", "Default", "More contrast"],
        rows: [
          ["Outer ring", focusWidth.outer, focusWidthContrastMore.outer],
          ["Inner ring", focusWidth.inner, focusWidthContrastMore.inner],
        ],
      }),
    ),
  );
}
