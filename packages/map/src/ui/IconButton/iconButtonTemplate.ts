// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import { icon as iconClass } from "../Icon/Icon.css";
import { iconButton, iconSlot } from "./IconButton.css";

/** What {@link iconButtonTemplate} draws. */
export interface IconButtonTemplateOptions {
  /** The accessible name. Describe the action, for example "Close card". */
  readonly label: string;
  /** The icon, from `icons.generated`. */
  readonly icon: IconDrawing;
  /** Called on a click. */
  readonly onClick: () => void;
  /** `control` is 48 px square and `compact` is 44 px. Defaults to `control`. */
  readonly size?: "control" | "compact";
  /** The button's `data-testid`. */
  readonly testId?: string;
}

/**
 * A button that shows only an icon, as the React `IconButton` draws it: the
 * same recipe, `type="button"` and the icon in its slot. It has no pressed,
 * busy, disabled, expanded or mirrored state yet: a Lit parent that needs one
 * adds it here, as `buttonTemplate` took its options.
 */
export function iconButtonTemplate({
  label,
  icon,
  onClick,
  size = "control",
  testId,
}: IconButtonTemplateOptions): TemplateResult {
  return html`<button
    type="button"
    class=${iconButton({ size, pressed: false })}
    aria-label=${label}
    data-testid=${testId ?? nothing}
    @click=${onClick}
  >${drawIcon(icon, `${iconClass} ${iconSlot}`)}</button>`;
}
