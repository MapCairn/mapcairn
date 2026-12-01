// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { icon as iconClass, mirroredInRtl } from "../Icon/Icon.css";
import { iconButton, iconSlot } from "./IconButton.css";

/** What {@link iconButtonTemplate} draws. */
export interface IconButtonTemplateOptions {
  /** The accessible name. Describe the action, for example "Close card". */
  readonly label: string;
  /** The icon, from `icons.generated`. */
  readonly icon: IconDrawing;
  /** Called on a click, unless the button is disabled. */
  readonly onClick: () => void;
  /** `compact` is 44 px and `control` is 48 px, as the React `IconButton` has them. Defaults to `compact`. */
  readonly size?: "control" | "compact";
  /**
   * Disables the action with `aria-disabled`. The button stays focusable so
   * its name is still discoverable, and clicks do nothing.
   */
  readonly disabled?: boolean;
  /**
   * Flips the icon when the page reads right to left, for one that points
   * along the reading direction, such as an undo arrow.
   */
  readonly mirrorInRtl?: boolean;
  /** The button's `data-testid`. */
  readonly testId?: string;
  /** The name of the control focus returns to when a surface closes, written as `data-focus-target`. */
  readonly focusTarget?: string;
}

/**
 * A button that shows only an icon, as the React `IconButton` draws it: the
 * same recipe, `type="button"` and the icon in its slot. `aria-disabled` is
 * drawn only when set, and a click then does nothing with the button still
 * focusable. It has no pressed, busy or expanded state yet: a Lit parent that
 * needs one adds it here, as `buttonTemplate` took its options.
 */
export function iconButtonTemplate({
  label,
  icon,
  onClick,
  size = "compact",
  disabled = false,
  mirrorInRtl = false,
  testId,
  focusTarget,
}: IconButtonTemplateOptions): TemplateResult {
  const onPress = () => {
    if (disabled) {
      return;
    }
    onClick();
  };
  const glyphClass = mirrorInRtl
    ? `${iconClass} ${iconSlot} ${mirroredInRtl}`
    : `${iconClass} ${iconSlot}`;
  return html`<button
    type="button"
    class=${iconButton({ size, pressed: false })}
    aria-label=${label}
    aria-disabled=${disabled ? "true" : nothing}
    data-testid=${testId ?? nothing}
    data-focus-target=${focusTarget ?? nothing}
    @click=${onPress}
  >${drawIcon(icon, glyphClass)}</button>`;
}
