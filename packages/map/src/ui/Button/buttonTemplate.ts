// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { CIRCLE_NOTCH_ICON } from "../../lit/icons.generated";
import { icon as iconClass, mirroredInRtl, spinning } from "../Icon/Icon.css";
import { button } from "./Button.css";

/** What {@link buttonTemplate} draws. */
export interface ButtonTemplateOptions {
  /** The fill, as the React `Button` takes it. */
  readonly variant: "primary" | "secondary" | "quiet";
  /** The visible text, which names the button. */
  readonly label: string;
  /** Called on a click, unless the button is disabled or busy. */
  readonly onClick: () => void;
  /** A leading icon, from `icons.generated`. */
  readonly icon?: IconDrawing;
  /**
   * Replaces the leading icon with a spinning loader and sets `aria-busy`.
   * Clicks are ignored while busy. The visible label stays.
   */
  readonly busy?: boolean;
  /**
   * Disables the action with `aria-disabled`. The button stays focusable and
   * clicks do nothing.
   */
  readonly disabled?: boolean;
  /**
   * Flips the icon when the page reads right to left, for one that points
   * along the reading direction, such as a back arrow.
   */
  readonly mirrorInRtl?: boolean;
  /** The button's `data-testid`. */
  readonly testId?: string;
  /** The id of the element that describes the button, for `aria-describedby`. */
  readonly describedBy?: string;
}

/** The classes of the leading icon, in the order the React `Icon` writes them. */
function iconClasses(busy: boolean, mirrorInRtl: boolean): string {
  return [iconClass, busy ? spinning : "", mirrorInRtl ? mirroredInRtl : ""]
    .filter(Boolean)
    .join(" ");
}

/**
 * A text button, as the React `Button` draws it: the same recipe, so the two
 * look alike, `type="button"` so it never submits a form, and the same busy
 * and disabled behaviour (`aria-busy` and `aria-disabled` only when set, and
 * a click that does nothing, with the button still focusable). It does not
 * `preventDefault` on a click it ignores, as the React `Button` does, because
 * it is always `type="button"` and has no default action to stop. An icon that
 * points along the reading direction is flipped in right-to-left text with
 * `mirrorInRtl`, as the React `Button` does.
 */
export function buttonTemplate({
  variant,
  label,
  onClick,
  icon,
  busy = false,
  disabled = false,
  mirrorInRtl = false,
  testId,
  describedBy,
}: ButtonTemplateOptions): TemplateResult {
  const leading = busy ? CIRCLE_NOTCH_ICON : icon;
  const onPress = () => {
    if (disabled || busy) {
      return;
    }
    onClick();
  };
  return html`<button
    type="button"
    class=${button({ variant })}
    aria-busy=${busy ? "true" : nothing}
    aria-disabled=${disabled ? "true" : nothing}
    aria-describedby=${describedBy ?? nothing}
    data-testid=${testId ?? nothing}
    @click=${onPress}
  >${leading ? drawIcon(leading, iconClasses(busy, mirrorInRtl)) : nothing}${label}</button>`;
}
