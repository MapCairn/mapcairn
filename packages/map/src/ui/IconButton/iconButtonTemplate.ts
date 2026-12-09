// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { CIRCLE_NOTCH_ICON } from "../../lit/icons.generated";
import { icon as iconClass, mirroredInRtl, spinning } from "../Icon/Icon.css";
import { iconButton, iconSlot, pressedBar } from "./IconButton.css";

/** What {@link iconButtonTemplate} draws. */
export interface IconButtonTemplateOptions {
  /** The accessible name. Describe the action, for example "Close card". */
  readonly label: string;
  /** The icon, from `icons.generated`. */
  readonly icon: IconDrawing;
  /** Called with the click's event, unless the button is disabled. */
  readonly onClick: (event: Event) => void;
  /** `compact` is 44 px and `control` is 48 px, in px. Defaults to `compact`. */
  readonly size?: "control" | "compact";
  /**
   * Disables the action with `aria-disabled`. The button stays focusable so
   * its name is still discoverable, and clicks do nothing.
   */
  readonly disabled?: boolean;
  /**
   * Shows a spinning loader in place of the icon and sets `aria-busy`. Clicks
   * are ignored while busy.
   */
  readonly busy?: boolean;
  /**
   * Flips the icon when the page reads right to left, for one that points
   * along the reading direction, such as an undo arrow.
   */
  readonly mirrorInRtl?: boolean;
  /** The button's `data-testid`. */
  readonly testId?: string;
  /** The name of the control focus returns to when a surface closes, written as `data-focus-target`. */
  readonly focusTarget?: string;
  /** Sets `aria-expanded` for a button that opens a popover or panel. */
  readonly expanded?: boolean;
  /** The id of the element that describes the button, for `aria-describedby`. */
  readonly describedBy?: string;
  /** Sets `aria-controls` to the id of the element it opens or changes. */
  readonly controls?: string;
  /**
   * Makes it a toggle. Draws `aria-pressed` and a shape change (tinted fill
   * plus a bar under the icon). Leave undefined for a plain action button.
   */
  readonly pressed?: boolean;
  /** Sets `aria-haspopup` for a button that opens a dialog, which is neither expanded nor pressed. */
  readonly hasPopup?: "dialog";
  /** Sets `aria-keyshortcuts` to the shortcut that does the same as the button. */
  readonly keyShortcuts?: string;
  /** A class added after the recipe's, to override it (DESIGN.md, "Overriding a primitive"). */
  readonly className?: string;
}

/**
 * A button that shows only an icon: the recipe, `type="button"` and the icon
 * in its slot. `aria-disabled` is drawn only when set, and a click then does
 * nothing with the button still focusable. While `busy` it shows a spinning
 * loader in place of the icon, sets `aria-busy` and ignores a click. A button
 * told whether it is `pressed` is a toggle.
 */
export function iconButtonTemplate({
  label,
  icon,
  onClick,
  size = "compact",
  disabled = false,
  busy = false,
  mirrorInRtl = false,
  testId,
  focusTarget,
  expanded,
  controls,
  describedBy,
  pressed,
  hasPopup,
  keyShortcuts,
  className,
}: IconButtonTemplateOptions): TemplateResult {
  const onPress = (event: Event) => {
    if (disabled || busy) {
      return;
    }
    onClick(event);
  };
  const glyphClass = [
    iconClass,
    iconSlot,
    busy ? spinning : "",
    mirrorInRtl ? mirroredInRtl : "",
  ]
    .filter(Boolean)
    .join(" ");
  const recipe = iconButton({ size, pressed: pressed === true });
  const bar =
    pressed === true
      ? html`<span class=${pressedBar} aria-hidden="true"></span>`
      : nothing;
  return html`<button
    type="button"
    class=${className === undefined ? recipe : `${recipe} ${className}`}
    aria-label=${label}
    aria-pressed=${pressed ?? nothing}
    aria-expanded=${expanded ?? nothing}
    aria-controls=${controls ?? nothing}
    aria-describedby=${describedBy ?? nothing}
    aria-haspopup=${hasPopup ?? nothing}
    aria-keyshortcuts=${keyShortcuts ?? nothing}
    aria-disabled=${disabled ? "true" : nothing}
    aria-busy=${busy ? "true" : nothing}
    data-testid=${testId ?? nothing}
    data-focus-target=${focusTarget ?? nothing}
    @click=${onPress}
  >${drawIcon(busy ? CIRCLE_NOTCH_ICON : icon, glyphClass)}${bar}</button>`;
}
