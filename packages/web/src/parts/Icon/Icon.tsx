// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ComponentType, SVGProps } from "react";
import { icon, mirroredInRtl } from "./Icon.css";

/**
 * The shape of an icon component such as a Phosphor icon. Callers import the
 * icon by name from `@phosphor-icons/react` and pass it in.
 */
export type IconComponent = ComponentType<
  SVGProps<SVGSVGElement> & {
    size?: number | string;
    weight?: "regular" | "fill";
  }
>;

/** The weight every icon is drawn in. */
const ICON_WEIGHT = "regular";

/** The weight of an icon asked to be solid. */
const SOLID_WEIGHT = "fill";

/** Props for {@link Icon}. */
export interface IconProps
  extends Omit<SVGProps<SVGSVGElement>, "ref" | "children"> {
  /** The icon component to draw, for example `Copy` from `@phosphor-icons/react`. */
  readonly icon: IconComponent;
  /** Draws the icon solid, as for a heart; every other icon uses the one regular weight. */
  readonly filled?: boolean;
  /**
   * Flips the icon when the page reads right to left. Set it on an icon that
   * points along the reading direction, such as a back arrow or a next
   * chevron; leave it off for one that does not.
   */
  readonly mirrorInRtl?: boolean;
}

/**
 * Draws one icon at the system size in the one weight, on the host's own
 * pages. It is decorative: hidden from assistive technology and not focusable,
 * so whatever holds it carries the name.
 */
export function Icon({
  icon: Glyph,
  filled = false,
  mirrorInRtl = false,
  className,
  ...rest
}: IconProps) {
  const classes = [icon, mirrorInRtl ? mirroredInRtl : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <Glyph
      focusable="false"
      weight={filled ? SOLID_WEIGHT : ICON_WEIGHT}
      {...rest}
      aria-hidden
      className={classes}
    />
  );
}
