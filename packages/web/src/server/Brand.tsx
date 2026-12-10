/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as styles from "../app/Brand.css";
import {
  MARK_HALO_WIDTH,
  MARK_STONE_WIDTH,
  MARK_VIEW_BOX,
  STONES,
} from "../app/cairnStones";

/** The brand's name, set beside the mark on wide screens. */
const BRAND_NAME = "MapCairn";

/**
 * The MapCairn cairn: four uneven stones in a calm taper, each resting on the one below,
 * decorative and hidden from assistive technology. The product page and the
 * playground's brand template both draw it.
 */
function BrandMark() {
  return (
    <svg
      class={styles.mark}
      viewBox={MARK_VIEW_BOX}
      aria-hidden="true"
      focusable="false"
      data-testid="brand-mark"
    >
      <g stroke-linejoin="round">
        {STONES.map(({ points }) => (
          <g key={points}>
            <polygon
              class={styles.halo}
              stroke-width={MARK_HALO_WIDTH}
              points={points}
            />
            <polygon
              class={styles.stone}
              stroke-width={MARK_STONE_WIDTH}
              points={points}
            />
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
