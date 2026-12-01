// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type HTMLAttributes, type ReactNode, type Ref, useId } from "react";
import type { HeadingLevel } from "./headingLevel";
import { heading, section } from "./Section.css";

export { type HeadingLevel, nextHeadingLevel } from "./headingLevel";

/** Props for {@link Section}. */
export interface SectionProps
  extends Omit<HTMLAttributes<HTMLElement>, "children" | "title"> {
  /** The heading text. It also names the section. */
  readonly title: string;
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /**
   * Receives the heading element. The heading takes focus from script
   * (`tabIndex` -1), so the sheet can move focus to a section it opens on.
   */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** The section's content, below the heading. */
  readonly children?: ReactNode;
}

/**
 * A titled block of the sheet: a `section` named by a real heading. All the
 * sheet's sections use it, so headings, spacing and naming stay uniform.
 */
export function Section({
  title,
  headingLevel = 3,
  headingRef,
  className,
  children,
  ...rest
}: SectionProps) {
  const headingId = useId();
  const Heading = `h${headingLevel}` as const;
  return (
    <section
      {...rest}
      aria-labelledby={headingId}
      className={className ? `${section} ${className}` : section}
    >
      <Heading
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className={heading}
      >
        {title}
      </Heading>
      {children}
    </section>
  );
}
