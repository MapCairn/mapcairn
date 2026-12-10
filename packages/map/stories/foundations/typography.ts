// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import { tokens, tokenValues } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** The sample sentence, set at each step. */
const SAMPLE = "Cape Town to Stellenbosch, 54.3 km";

/** The steps, smallest first, as `tokens.type` names them. */
const STEPS = ["small", "body", "large", "title", "display"] as const;

/** One line set at a step, in a weight. */
function line(
  step: (typeof STEPS)[number],
  weight: keyof typeof tokens.type.weight,
): HTMLElement {
  const text = make("p", styles.typeSample, SAMPLE);
  text.style.fontFamily = tokens.type.family;
  text.style.fontSize = tokens.type[step].size;
  text.style.lineHeight = tokens.type[step].lineHeight;
  text.style.letterSpacing = tokens.type[step].tracking;
  text.style.fontWeight = tokens.type.weight[weight];
  return text;
}

/** The type page: each step with its size, line height and tracking, and the weights. */
export function typographyPage(): HTMLElement {
  const { typeScale, fontWeight, fontFamily } = tokenValues;
  const main = page(
    "Typography",
    "Set text with these steps in IBM Plex Sans; sizes are in rem, so they follow the reader's own text size.",
    section(
      "Scale",
      dataTable({
        caption: "Type steps, regular weight",
        headers: ["Step", "Size", "Line height", "Tracking", "Sample"],
        rows: STEPS.map((step) => [
          step,
          typeScale[step].size,
          typeScale[step].lineHeight,
          typeScale[step].tracking,
          line(step, "regular"),
        ]),
      }),
    ),
    section(
      "Weights",
      dataTable({
        caption: "Type weights",
        headers: ["Weight", "Value", "Sample"],
        rows: (Object.keys(fontWeight) as (keyof typeof fontWeight)[]).map(
          (name) => [name, fontWeight[name], line("large", name)],
        ),
      }),
    ),
    section(
      "Family",
      dataTable({
        caption: "Font stack",
        headers: ["Token", "Value"],
        rows: [["family", fontFamily]],
      }),
    ),
  );
  return main;
}
