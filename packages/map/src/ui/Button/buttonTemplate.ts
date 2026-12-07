// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { CIRCLE_NOTCH_ICON } from "../../lit/icons.generated";
import { icon as iconClass, mirroredInRtl, spinning } from "../Icon/Icon.css";
import { button } from "./Button.css";

/** What {@link buttonTemplate} draws. */
export interface ButtonTemplateOptions {
  /** The fill. */
  readonly variant: "primary" | "secondary" | "quiet";
  /**
   * The visible text, which names the button. A template lets part of it have
   * its own class, such as a count in lighter type.
   */
  readonly label: string | TemplateResult;
  /**
   * The accessible name, when it says more than the visible text. It must
   * hold the visible text (label in name), at its start where the words allow.
   */
  readonly ariaLabel?: string;
  /** Makes the button a toggle: `aria-pressed` says which way, both ways. */
  readonly pressed?: boolean;
  /** A class added after the button's own. */
  readonly className?: string;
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
   * Disables the action with `aria-disabled`. Clicks do nothing and the button
   * leaves the tab order (`tabindex="-1"`), but keeps focus it already has, so
   * a press that disables it does not lose the person's place.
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
  /** The name of the control focus returns to when a surface closes, written as `data-focus-target`. */
  readonly focusTarget?: string;
}

/** The classes of the leading icon. */
function iconClasses(busy: boolean, mirrorInRtl: boolean): string {
  return [iconClass, busy ? spinning : "", mirrorInRtl ? mirroredInRtl : ""]
    .filter(Boolean)
    .join(" ");
}

/**
 * A text button: the recipe, `type="button"` so it never submits a form, and
 * the busy and disabled behaviour (`aria-busy` and `aria-disabled` only when
 * set, and a click that does nothing; a disabled button is out of the tab order but can hold focus). It
 * does not `preventDefault` on a click it ignores, because it is always
 * `type="button"` and has no default action to stop. An icon that points along
 * the reading direction is flipped in right-to-left text with `mirrorInRtl`.
 */
export function buttonTemplate({
  variant,
  label,
  ariaLabel,
  className,
  onClick,
  icon,
  busy = false,
  disabled = false,
  mirrorInRtl = false,
  testId,
  describedBy,
  focusTarget,
  pressed,
}: ButtonTemplateOptions): TemplateResult {
  const leading = busy ? CIRCLE_NOTCH_ICON : icon;
  const recipe = button({ variant });
  const onPress = () => {
    if (disabled || busy) {
      return;
    }
    onClick();
  };
  return html`<button
    type="button"
    class=${className ? `${recipe} ${className}` : recipe}
    aria-label=${ariaLabel ?? nothing}
    aria-busy=${busy ? "true" : nothing}
    aria-disabled=${disabled ? "true" : nothing}
    tabindex=${disabled ? "-1" : nothing}
    aria-pressed=${pressed === undefined ? nothing : String(pressed)}
    aria-describedby=${describedBy ?? nothing}
    data-testid=${testId ?? nothing}
    data-focus-target=${focusTarget ?? nothing}
    @click=${onPress}
  >${leading ? drawIcon(leading, iconClasses(busy, mirrorInRtl)) : nothing}${label}</button>`;
}
