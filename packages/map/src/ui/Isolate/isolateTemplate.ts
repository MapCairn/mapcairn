// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, type TemplateResult } from "lit";

/**
 * Keeps a run of text in its own bidirectional context, as the React
 * `Isolate` does: a `bdi`, which takes its direction from its first strong
 * letter. Use it for a figure or a name that is not catalogue copy, such as a
 * distance or a duration in a sentence.
 */
export function isolateTemplate(content: string): TemplateResult {
  return html`<bdi>${content}</bdi>`;
}
