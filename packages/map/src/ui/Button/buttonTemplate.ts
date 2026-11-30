// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, type TemplateResult } from "lit";
import { button } from "./Button.css";

/** What {@link buttonTemplate} draws. */
export interface ButtonTemplateOptions {
  /** The fill, as the React `Button` takes it. */
  readonly variant: "primary" | "secondary" | "quiet";
  /** The visible text, which names the button. */
  readonly label: string;
  /** Called on a click. */
  readonly onClick: () => void;
}

/**
 * A text button, as the React `Button` draws it: the same recipe, so the two
 * look alike, and `type="button"` so it never submits a form. It has no icon,
 * busy state or `aria-disabled` yet: a Lit parent that needs one adds it here
 * with the section that needs it.
 */
export function buttonTemplate({
  variant,
  label,
  onClick,
}: ButtonTemplateOptions): TemplateResult {
  return html`<button type="button" class=${button({ variant })} @click=${onClick}>${label}</button>`;
}
