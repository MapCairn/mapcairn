// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, type TemplateResult } from "lit";
import { drawIcon } from "../../lit/drawIcon";
import { CARET_DOWN_ICON } from "../../lit/icons.generated";
import { icon as iconClass } from "../Icon/Icon.css";
import { nativeSelectCaret, nativeSelectField } from "./NativeInput.css";

/**
 * Wraps a native `select` that has the `nativeSelect` class with the caret of
 * the icon set, so every select reads as one of the inputs around it. The
 * caret is decorative and takes no press: the select stays the one control.
 */
export function nativeSelectTemplate(select: TemplateResult): TemplateResult {
  return html`<span class=${nativeSelectField}>${select}${drawIcon(CARET_DOWN_ICON, `${iconClass} ${nativeSelectCaret}`)}</span>`;
}
