// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { CIRCLE_NOTCH_ICON } from "../../lit/icons.generated";
import { icon as iconClass, spinning } from "../Icon/Icon.css";
import { button } from "./Button.css";

/** What {@link buttonTemplate} draws. */
export interface ButtonTemplateOptions {
  /** The fill, as the React `Button` takes it. */
  readonly variant: "primary" | "secondary" | "quiet";
  /** The visible text, which names the button. */
  readonly label: string;
  /** Called on a click, unless the button is busy. */
  readonly onClick: () => void;
  /** A leading icon, from `icons.generated`. */
  readonly icon?: IconDrawing;
  /**
   * Replaces the leading icon with a spinning loader and sets `aria-busy`.
   * Clicks are ignored while busy. The visible label stays.
   */
  readonly busy?: boolean;
  /** The button's `data-testid`. */
  readonly testId?: string;
}

/**
 * A text button, as the React `Button` draws it: the same recipe, so the two
 * look alike, `type="button"` so it never submits a form, and the same busy
 * behaviour (`aria-busy` only when set, a click that does nothing, and the
 * button still focusable). It has no `aria-disabled` or right-to-left
 * mirroring yet: a Lit parent that needs one adds it here.
 */
export function buttonTemplate({
  variant,
  label,
  onClick,
  icon,
  busy = false,
  testId,
}: ButtonTemplateOptions): TemplateResult {
  const leading = busy ? CIRCLE_NOTCH_ICON : icon;
  const onPress = () => {
    if (busy) {
      return;
    }
    onClick();
  };
  return html`<button
    type="button"
    class=${button({ variant })}
    aria-busy=${busy ? "true" : nothing}
    data-testid=${testId ?? nothing}
    @click=${onPress}
  >${leading ? drawIcon(leading, busy ? `${iconClass} ${spinning}` : iconClass) : nothing}${label}</button>`;
}
