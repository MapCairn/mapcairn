// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens, tokenValues } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, sample, section } from "./page";

/** The spacing steps, with the screen inset, as `tokens.space` names them. */
type SpaceName = keyof typeof tokens.space;

/** A bar as wide as the token, beside its value. */
function spaceCell(name: SpaceName, value: string): HTMLElement {
  const bar = sample(styles.spaceBar);
  bar.style.inlineSize = tokens.space[name];
  return make("span", undefined, bar, ` ${value}`);
}

/** The spacing page: the scale, the inset and the interactive sizes. */
export function spacingPage(): HTMLElement {
  const { space, inset, size } = tokenValues;
  const steps: Record<SpaceName, string> = { ...space, inset };
  return page(
    "Spacing",
    "Space things with these steps only; each bar below is as wide as its token.",
    section(
      "Scale",
      dataTable({
        caption: "Spacing tokens",
        headers: ["Token", "Value"],
        rows: (Object.keys(steps) as SpaceName[]).map((name) => [
          name,
          spaceCell(name, steps[name]),
        ]),
      }),
    ),
    section(
      "Sizes",
      dataTable({
        caption: "Interactive sizes",
        headers: ["Token", "Value"],
        rows: Object.entries(size),
      }),
    ),
  );
}
