/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  ARROW_CLOCKWISE_ICON,
  CARET_DOWN_ICON,
  CHECK_ICON,
  COPY_ICON,
  HEART_FILL_ICON,
  LIST_ICON,
  X_ICON,
} from "../icons.generated";
import { icon } from "../parts/Icon/Icon.css";

/**
 * The icons the host's pages draw, each from `icons.generated.ts`, which
 * copies Phosphor's own artwork (`@phosphor-icons/core`, MIT) in its regular
 * weight, except the heart, which is the solid one. Each is a path in a 256
 * by 256 box.
 */
const ICONS = {
  arrowClockwise: ARROW_CLOCKWISE_ICON,
  caretDown: CARET_DOWN_ICON,
  check: CHECK_ICON,
  copy: COPY_ICON,
  heartSolid: HEART_FILL_ICON,
  list: LIST_ICON,
  x: X_ICON,
} as const;

/** The name of an icon the host's pages can draw. */
export type IconName = keyof typeof ICONS;

/** Props for {@link Icon}. */
export interface IconProps {
  readonly name: IconName;
  /** A class added after the icon's own. */
  readonly class?: string;
}

/**
 * One decorative icon, drawn inline at the system size: hidden from assistive
 * technology and not focusable, so whatever holds it carries the name.
 */
export function Icon({ name, class: className }: IconProps) {
  const drawing = ICONS[name];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox={drawing.viewBox}
      fill="currentColor"
      focusable="false"
      aria-hidden="true"
      class={className === undefined ? icon : `${icon} ${className}`}
    >
      <path d={drawing.path} />
    </svg>
  );
}
