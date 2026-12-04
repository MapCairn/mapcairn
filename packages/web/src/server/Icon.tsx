/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { icon } from "../parts/Icon/Icon.css";

/**
 * The outline of each icon the Worker's pages draw, from Phosphor's own
 * artwork (`@phosphor-icons/core`, MIT) in its regular weight, except the
 * heart, which is the solid one. Each is a path in a 256 by 256 box.
 */
const ICON_PATHS = {
  arrowClockwise:
    "M240,56v48a8,8,0,0,1-8,8H184a8,8,0,0,1,0-16H211.4L184.81,71.64l-.25-.24a80,80,0,1,0-1.67,114.78,8,8,0,0,1,11,11.63A95.44,95.44,0,0,1,128,224h-1.32A96,96,0,1,1,195.75,60L224,85.8V56a8,8,0,1,1,16,0Z",
  caretDown:
    "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z",
  check:
    "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z",
  copy: "M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z",
  heartSolid:
    "M240,102c0,70-103.79,126.66-108.21,129a8,8,0,0,1-7.58,0C119.79,228.66,16,172,16,102A62.07,62.07,0,0,1,78,40c20.65,0,38.73,8.88,50,23.89C139.27,48.88,157.35,40,178,40A62.07,62.07,0,0,1,240,102Z",
  x: "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z",
} as const;

/** The name of an icon the Worker's pages can draw. */
export type IconName = keyof typeof ICON_PATHS;

/** Props for {@link Icon}. */
export interface IconProps {
  readonly name: IconName;
  /** A class added after the icon's own. */
  readonly class?: string;
}

/**
 * One decorative icon, drawn inline at the system size: hidden from assistive
 * technology and not focusable, so whatever holds it carries the name. It is
 * the Worker's counterpart of `parts/Icon/Icon.tsx`, which the pages still on
 * React Router use.
 */
export function Icon({ name, class: className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 256 256"
      fill="currentColor"
      focusable="false"
      aria-hidden="true"
      class={className === undefined ? icon : `${icon} ${className}`}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
