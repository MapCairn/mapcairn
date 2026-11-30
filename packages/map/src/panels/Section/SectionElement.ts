// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { PropertyDeclarations } from "lit";
import { PrivateElement } from "../../lit/PrivateElement";
import type { HeadingLevel } from "./headingLevel";
import { sectionHeading } from "./sectionTemplate";

/**
 * What every panel section element shares: the id and level of the heading
 * that names its `section` (so the sheet can focus it), and the heading itself
 * once drawn. A section extends this, adds its own properties, and draws with
 * `sectionTemplate` from `this.headingId` and `this.headingLevel`.
 */
export abstract class SectionElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    headingId: { attribute: false },
    headingLevel: { attribute: false },
  };

  /** The heading's id, which names the section. Unique on the page. */
  declare headingId: string;
  /** The heading level. */
  declare headingLevel: HeadingLevel;

  constructor() {
    super();
    this.headingId = "";
    this.headingLevel = 3;
  }

  /** The section's heading, which a parent may focus. Null before it is drawn. */
  get heading(): HTMLHeadingElement | null {
    return sectionHeading(this, this.headingId);
  }
}
