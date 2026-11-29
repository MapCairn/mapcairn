// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { VisuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden";
import { ExampleMap } from "./ExampleMap";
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
 * Two `<mapcairn-map>` elements on one page, for the browser tests of what a
 * page with several maps exposes to a screen reader. Each map has a `label`
 * unless `unlabelled` is set, and the page holds the one `main` landmark.
 * Render it only in the browser (see `ClientOnly`). Served only in development
 * and e2e builds (`designGuideRoutes.ts`).
 */
export function TwoMaps({ unlabelled = false }: TwoMapsProps) {
  return (
    <main className={styles.page} data-design-guide={DESIGN_GUIDE_MARKER}>
      <VisuallyHidden as="h1">Two maps</VisuallyHidden>
      {LABELS.map((label) => (
        <div key={label} className={styles.cell}>
          <ExampleMap
            className={styles.map}
            label={unlabelled ? undefined : label}
          />
        </div>
      ))}
    </main>
  );
}
