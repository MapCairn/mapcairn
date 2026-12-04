/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import * as styles from "../app/Brand.css";
import { STONES } from "../app/cairnStones";

/** The brand's name, set beside the mark on wide screens. */
const BRAND_NAME = "MapCairn";

/**
 * The MapCairn cairn: four uneven stones, each resting on the one below,
 * decorative and hidden from assistive technology. It is the Worker's
 * counterpart of the mark in `app/Brand.tsx`, which the map page still draws
 * through React.
 */
function BrandMark() {
  return (
    <svg
      class={styles.mark}
      viewBox="65 76 386 360"
      aria-hidden="true"
      focusable="false"
      data-testid="brand-mark"
    >
      <g transform="translate(0 -35)" stroke-linejoin="round">
        {STONES.map(({ points, offset }) => (
          <g key={points} transform={offset}>
            <polygon class={styles.halo} stroke-width="30" points={points} />
            <polygon class={styles.stone} stroke-width="16" points={points} />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The brand lockup: the cairn and the name beside it. */
export function Brand() {
  return (
    <>
      <BrandMark />
      <span class={styles.name} data-testid="brand-name">
        {BRAND_NAME}
      </span>
    </>
  );
}
