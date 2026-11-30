// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { TemplateResult } from "lit";
import { html as staticHtml } from "lit/static-html.js";
import type { HeadingLevel } from "../panels/Section/headingLevel";
import { headingTag } from "../panels/Section/sectionTemplate";
import * as styles from "./Layers.css";

/** The levels a card's or a list's heading takes, below the heading of the section that holds it. */
export type CardHeadingLevel = 3 | 4 | 5 | 6;

/** What {@link cardHeadingTemplate} draws. */
export interface CardHeadingOptions {
  readonly level: HeadingLevel;
  /** The heading's id, which names the card. Unique on the page. */
  readonly id: string;
  readonly testId: string;
  /** What the heading holds: plain text, or a template such as a name kept in its own text direction. */
  readonly content: string | TemplateResult;
}

/**
 * The heading of a card or a list, as the React one draws it: the same class,
 * focusable from script and skipped by the tab key. Its tag is the one every
 * Lit heading takes (`headingTag`).
 */
export function cardHeadingTemplate({
  level,
  id,
  testId,
  content,
}: CardHeadingOptions): TemplateResult {
  const tag = headingTag(level);
  return staticHtml`<${tag} id=${id} tabindex="-1" class=${styles.cardHeading} data-testid=${testId}>${content}</${tag}>`;
}
