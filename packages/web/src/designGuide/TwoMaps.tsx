/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  EXAMPLE_MAP_ATTRIBUTE,
  EXAMPLE_MAP_LABEL_ATTRIBUTE,
} from "../host/pageMarkup";
import { VisuallyHidden } from "../server/parts/VisuallyHidden";
import { DESIGN_GUIDE_MARKER } from "./marker";
import * as styles from "./TwoMaps.css";

/** The two labels, for the two maps on the page. */
const LABELS = ["First", "Second"] as const;

/** Props for {@link TwoMaps}. */
export interface TwoMapsProps {
  /** Whether to leave the maps without a `label`. */
  readonly unlabelled?: boolean;
}

/**
 * Two boxes for `<mapcairn-map>` elements on one page, for the browser tests of
 * what a page with several maps exposes to a screen reader. The page's script
 * draws a map in each, with a `label` unless `unlabelled` is set, and the page
 * holds the one `main` landmark. Served only in development and e2e builds.
 */
export function TwoMaps({ unlabelled = false }: TwoMapsProps) {
  return (
    <main class={styles.page} data-design-guide={DESIGN_GUIDE_MARKER}>
      <VisuallyHidden as="h1">Two maps</VisuallyHidden>
      {LABELS.map((label) => (
        <div
          key={label}
          class={styles.cell}
          {...{
            [EXAMPLE_MAP_ATTRIBUTE]: "",
            ...(unlabelled ? {} : { [EXAMPLE_MAP_LABEL_ATTRIBUTE]: label }),
          }}
        />
      ))}
    </main>
  );
}
