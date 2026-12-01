// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { icon as iconClass, mirroredInRtl } from "./Icon.css";

/** What {@link iconTemplate} draws. */
export interface IconTemplateOptions {
  /** The icon, from `icons.generated`. */
  readonly icon: IconDrawing;
  /**
   * Flips the icon when the page reads right to left, for one that points
   * along the reading direction, such as a next chevron.
   */
  readonly mirrorInRtl?: boolean;
  /** A class added after the icon's own. */
  readonly className?: string;
}

/**
 * A decorative icon on its own, as the React `Icon` draws it without a label:
 * the same recipe, hidden from assistive technology. It has no label, no
 * spinning and no solid weight yet: a Lit parent that needs one adds it here,
 * as `buttonTemplate` took its options.
 */
export function iconTemplate({
  icon,
  mirrorInRtl = false,
  className,
}: IconTemplateOptions): TemplateResult {
  const classes = [iconClass, mirrorInRtl ? mirroredInRtl : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return drawIcon(icon, classes);
}
