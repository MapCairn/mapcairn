// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type TemplateResult } from "lit";
import { literal, html as staticHtml } from "lit/static-html.js";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import type { HeadingLevel } from "./headingLevel";
import * as styles from "./Section.css";

/**
 * The tag for each heading level. A tag name cannot be bound in a template, so
 * each is a fixed literal and a level picks one: nothing a caller passes
 * becomes markup.
 */
const HEADING_TAGS = {
  2: literal`h2`,
  3: literal`h3`,
  4: literal`h4`,
  5: literal`h5`,
  6: literal`h6`,
} as const satisfies Record<HeadingLevel, unknown>;

/**
 * The fixed tag literal for a heading level, to bind in a `lit/static-html`
 * template. Every Lit heading takes its tag here, so nothing a caller passes
 * becomes markup.
 */
export function headingTag(level: HeadingLevel) {
  return HEADING_TAGS[level];
}

/** What {@link sectionTemplate} draws. */
export interface SectionTemplateOptions {
  /** The heading's id, which names the section. Unique on the page. */
  readonly headingId: string;
  /** The heading level. */
  readonly level: HeadingLevel;
  /** The heading text. */
  readonly title: string;
  /** The section's test id. */
  readonly testId: string;
  /** The content below the heading: a template, nothing, or a list of either. */
  readonly content: TemplateResult | typeof nothing | readonly TemplateResult[];
  /** Marks the section `aria-busy` while true; otherwise it carries no such attribute. */
  readonly busy?: boolean;
  /**
   * Draws the heading hidden, for a screen reader and as the section's name,
   * when the sheet's title above it already says the same.
   */
  readonly hideHeading?: boolean;
}

/**
 * A titled block of the sheet: a `section` named by its heading, which takes
 * focus from script. Every section is drawn with it, so headings, spacing and
 * naming stay uniform.
 */
export function sectionTemplate({
  headingId,
  level,
  title,
  testId,
  content,
  busy = false,
  hideHeading = false,
}: SectionTemplateOptions): TemplateResult {
  const tag = headingTag(level);
  return html`<section
    class=${styles.section}
    aria-busy=${busy ? "true" : nothing}
    aria-labelledby=${headingId}
    data-testid=${testId}
  >
    ${staticHtml`<${tag} id=${headingId} tabindex="-1" class=${hideHeading ? visuallyHidden : styles.heading}>${title}</${tag}>`}
    ${content}
  </section>`;
}

/**
 * The heading `sectionTemplate` drew with this id, inside the element that drew
 * it, or null before it has drawn or when no heading carries the id.
 */
export function sectionHeading(
  root: Element,
  headingId: string,
): HTMLHeadingElement | null {
  const headings =
    root.querySelectorAll<HTMLHeadingElement>("h2, h3, h4, h5, h6");
  return Array.from(headings).find(({ id }) => id === headingId) ?? null;
}

/**
 * A heading for a group inside a section, such as Privacy or Keyboard. With a
 * `focusId` it is the one a sheet moves to by that id, so it can take focus
 * from script (`sectionHeading` finds it).
 */
export function subheadingTemplate(
  level: HeadingLevel,
  text: string,
  focusId?: string,
): TemplateResult {
  const tag = headingTag(level);
  return staticHtml`<${tag} id=${focusId ?? nothing} tabindex=${focusId === undefined ? nothing : "-1"} class=${styles.subheading}>${text}</${tag}>`;
}
