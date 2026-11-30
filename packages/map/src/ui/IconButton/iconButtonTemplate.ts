// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { icon as iconClass, mirroredInRtl } from "../Icon/Icon.css";
import { iconButton, iconSlot } from "./IconButton.css";

/** What {@link iconButtonTemplate} draws. */
export interface IconButtonTemplateOptions {
  /** The accessible name. Describe the action, for example "Clear points". */
  readonly label: string;
  /** The icon, from `icons.generated`. */
  readonly icon: IconDrawing;
  /** Called on a click, unless the button is disabled. */
  readonly onClick: () => void;
  /** Flips the icon when the page reads right to left, for one that points along the reading direction. */
  readonly mirrorInRtl?: boolean;
  /**
   * Disables the action with `aria-disabled`. The button stays focusable so
   * its name is still discoverable, and clicks do nothing.
   */
  readonly disabled?: boolean;
  /** The button's `data-testid`. */
  readonly testId?: string;
}

/**
 * A button that shows only an icon, as the React `IconButton` draws it: the
 * same recipe at its default size, `type="button"`, the name in `aria-label`
 * and `aria-disabled` only when set, with a click that does nothing then and
 * the button still focusable. It has no pressed, busy, expanded or compact
 * form yet: a Lit parent that needs one adds it here, to this one options
 * object.
 */
export function iconButtonTemplate({
  label,
  icon,
  onClick,
  mirrorInRtl = false,
  disabled = false,
  testId,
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
    class=${iconButton({ size: "control" })}
    aria-label=${label}
    aria-disabled=${disabled ? "true" : nothing}
    data-testid=${testId ?? nothing}
    @click=${onPress}
  >${drawIcon(icon, glyphClass)}</button>`;
}
