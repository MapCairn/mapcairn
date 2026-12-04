/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { icon, mirroredInRtl } from "../parts/Icon/Icon.css";

/** The grid every Phosphor icon is drawn on. */
const VIEW_BOX = "0 0 256 256";

/** Props for {@link PathIcon}. */
export interface PathIconProps {
  /** The path of the icon's regular weight on a 256 by 256 grid. */
  readonly path: string;
  /** Flips the icon when the page reads right to left, for one that points along the reading direction. */
  readonly mirrorInRtl?: boolean;
  /** Another class for the icon. */
  readonly class?: string;
}

/**
 * One icon drawn from path data (the style guide shows icons by name and path, which the Worker's `Icon` does not take), at the system size in the one weight, as inline SVG that takes its
 * colour from the text around it. It is decorative: hidden from assistive
 * technology and not focusable, so whatever holds it carries the name.
 */
export function PathIcon({
  path,
  mirrorInRtl = false,
  class: extra,
}: PathIconProps) {
  const classes = [icon, mirrorInRtl ? mirroredInRtl : "", extra ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <svg
      class={classes}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={VIEW_BOX}
      fill="currentColor"
      focusable="false"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
