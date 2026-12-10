/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as styles from "../app/Brand.css";
import { STONES } from "../app/cairnStones";

/** The brand's name, set beside the mark on wide screens. */
const BRAND_NAME = "MapCairn";

/** Props for {@link BrandMark}. */
export interface BrandMarkProps {
  /** The class that sizes the mark; the header's 24 px by default. */
  readonly class?: string;
  /** The test id of the mark. */
  readonly testId?: string;
  /** The class that paints each stone; the header's brand stylesheet by default. */
  readonly stoneClass?: string;
  /** The class that paints the halo under each stone; the header's by default. */
  readonly haloClass?: string;
}

/**
 * The MapCairn cairn: four uneven stones, each resting on the one below,
 * decorative and hidden from assistive technology. The product page, the
 * playground's brand template and the not-found page draw it.
 */
export function BrandMark({
  class: sizeClass = styles.mark,
  testId = "brand-mark",
  stoneClass = styles.stone,
  haloClass = styles.halo,
}: BrandMarkProps) {
  return (
    <svg
      class={sizeClass}
      viewBox="65 76 386 360"
      aria-hidden="true"
      focusable="false"
      data-testid={testId}
    >
      <g transform="translate(0 -35)" stroke-linejoin="round">
        {STONES.map(({ points, offset }) => (
          <g key={points} transform={offset}>
            <polygon class={haloClass} stroke-width="30" points={points} />
            <polygon class={stoneClass} stroke-width="16" points={points} />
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
