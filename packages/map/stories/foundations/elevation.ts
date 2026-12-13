// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens, tokenValues } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** The elevation tokens, named as `tokens.shadow` names them. */
const ELEVATIONS = ["floating", "sheet"] as const;

/** A radius token's name. */
type RadiusName = keyof typeof tokenValues.radius;

/** A card that carries a shadow token. */
function shadowCard(name: (typeof ELEVATIONS)[number]): HTMLElement {
  const card = make("li", styles.card, name);
  card.style.boxShadow = tokens.shadow[name];
  card.style.borderRadius = tokens.radius.control;
  return card;
}

/** A card that carries a radius token. */
function radiusCard(name: RadiusName): HTMLElement {
  const card = make("li", styles.card, name);
  card.style.borderRadius = tokens.radius[name];
  card.style.border = `1px solid ${tokens.colour.controlBoundary}`;
  return card;
}

/** The elevation and shape page: two shadows and the corner radii. */
export function elevationPage(): HTMLElement {
  const { themeValues, radius } = tokenValues;
  return page(
    "Elevation and shape",
    "Raise floating chrome with a shadow token and round it with a radius token, so every surface reads as one family.",
    section("Shadows", make("ul", styles.grid, ...ELEVATIONS.map(shadowCard))),
    section(
      "Shadow values",
      dataTable({
        caption: "Shadow tokens by theme",
        headers: ["Token", "Light", "Dark"],
        rows: ELEVATIONS.map((name) => [
          name,
          themeValues.light.shadow[name],
          themeValues.dark.shadow[name],
        ]),
      }),
    ),
    section(
      "Radii",
      make(
        "ul",
        styles.grid,
        ...(Object.keys(radius) as RadiusName[]).map(radiusCard),
      ),
      dataTable({
        caption: "Radius tokens",
        headers: ["Token", "Value"],
        rows: Object.entries(radius),
      }),
    ),
  );
}
