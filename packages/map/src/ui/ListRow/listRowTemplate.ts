// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { drawIcon } from "../../lit/drawIcon";
import { CHECK_ICON } from "../../lit/icons.generated";
import { icon as iconClass } from "../Icon/Icon.css";
import { check, listRow, row, secondary, text } from "./ListRow.css";

/** What {@link listRowTemplate} draws. */
export interface ListRowTemplateOptions {
  /** The row's main text. */
  readonly label: string;
  /** A second, quieter line under the label. None is drawn for an empty text. */
  readonly secondary?: string;
  /**
   * Marks the row as the current choice. Shown with a check icon and
   * `aria-current`, so selection does not depend on colour.
   */
  readonly selected?: boolean;
  /** The `data-testid` of the list item. */
  readonly testId?: string;
  /** Called on a press of the row. */
  readonly onClick: () => void;
}

/**
 * A list item for a list of choices, to be drawn inside a `ul` of the same
 * template: a `li` holding one full-width button, so the whole row is the
 * target. The `li` is the row's outer element, so list semantics and the
 * hairline between rows hold; nothing sits between the list and the item.
 */
export function listRowTemplate({
  label,
  secondary: secondaryText = "",
  selected = false,
  testId,
  onClick,
}: ListRowTemplateOptions): TemplateResult {
  // No white space inside the item: the row reads as its label and measures
  // alone, as the React row it replaces did.
  return html`<li class=${listRow} data-testid=${testId ?? nothing}><button
      type="button"
      class=${row({ selected })}
      aria-current=${selected ? "true" : nothing}
      @click=${onClick}
    ><span class=${text}><span>${label}</span>${
      secondaryText === ""
        ? nothing
        : html`<span class=${secondary}>${secondaryText}</span>`
    }</span>${selected ? drawIcon(CHECK_ICON, `${iconClass} ${check}`) : nothing}</button></li>`;
}
