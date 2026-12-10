// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { render } from "lit";
import type { IconDrawing } from "../../src/lit/drawIcon";
import * as drawings from "../../src/lit/icons.generated";
import { iconTemplate } from "../../src/ui/Icon/iconTemplate";
import * as styles from "./Foundations.css";
import { make, page, section } from "./page";

/** The suffix every generated export carries. */
const EXPORT_SUFFIX = "_ICON";

/** The Phosphor name of a generated export: `ARROW_LEFT_ICON` is `arrow-left`. */
export function iconName(exportName: string): string {
  return exportName
    .slice(0, exportName.length - EXPORT_SUFFIX.length)
    .toLowerCase()
    .replaceAll("_", "-");
}

/** The generated exports by Phosphor name, so the page lists what the package draws and nothing else. */
const ICONS: ReadonlyMap<string, IconDrawing> = new Map(
  Object.entries(drawings).map(([exportName, drawing]) => [
    iconName(exportName),
    drawing,
  ]),
);

/** The names of the icons the package draws, in alphabetical order. */
export const ICON_NAMES: readonly string[] = [...ICONS.keys()].sort();

/** One icon, drawn by the `Icon` primitive, above its name. */
function iconItem(name: string): HTMLElement {
  const drawing = ICONS.get(name);
  const mark = make("span", undefined);
  mark.dataset.sample = "";
  if (drawing !== undefined) {
    render(iconTemplate({ icon: drawing, className: styles.iconColour }), mark);
  }
  return make("li", styles.gridItem, mark, name);
}

/** The icons page: every icon the package draws, with its name. */
export function iconsPage(): HTMLElement {
  return page(
    "Icons",
    "Draw icons only from this set, through the Icon primitive; an icon is decorative, so a button that holds only an icon needs a name.",
    section(
      "Phosphor icons",
      make("ul", styles.grid, ...ICON_NAMES.map(iconItem)),
    ),
  );
}
