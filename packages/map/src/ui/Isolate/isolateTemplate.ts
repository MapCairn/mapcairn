// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, type TemplateResult } from "lit";

/** What {@link isolateTemplate} takes besides the text. */
export interface IsolateTemplateOptions {
  /**
   * Marks ASCII figures that always read left to right, such as the signed
   * coordinates `formatLatLng` writes. It sets `dir="ltr"` and
   * `translate="no"`. Leave it off for a name, a distance or any text whose
   * direction depends on its letters.
   */
  readonly figure?: boolean;
}

/**
 * Keeps a run of text in its own bidirectional context: a `bdi`, which takes
 * its direction from its first strong letter unless `figure` is set. Use it for
 * a figure or a name that is not catalogue copy, such as a distance, a
 * duration or a place name in a sentence. In right-to-left text these would
 * otherwise reorder, because the neighbouring punctuation and numbers take the
 * direction of the paragraph.
 */
export function isolateTemplate(
  content: string,
  { figure = false }: IsolateTemplateOptions = {},
): TemplateResult {
  return figure
    ? html`<bdi dir="ltr" translate="no">${content}</bdi>`
    : html`<bdi>${content}</bdi>`;
}
