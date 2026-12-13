// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { isHostLink, isWebAddress } from "../../ui/linkAddress";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { type HeadingLevel, nextHeadingLevel } from "../Section/headingLevel";
import { link, prose, subsection } from "../Section/Section.css";
import { SectionElement } from "../Section/SectionElement";
import {
  sectionTemplate,
  subheadingTemplate,
} from "../Section/sectionTemplate";
import { action, keys, shortcut, shortcuts } from "./HelpSection.css";
import type { HelpAbout, HelpAboutLink } from "./helpAbout";
import type { HelpContent, HelpSubsection } from "./helpContent";

/**
 * Help, drawn as a private element: a `section` named by its heading, the
 * topics of its `content` and, when the host gave one, the About block. It holds
 * no copy of its own: every word of `content` is looked up by its parent, and
 * the About block is the host's. The About links are drawn only for an address
 * that passes `isHostLink` (the home link and the further links) or `isWebAddress` (the link to
 * another site) here, where they are written.
 */
export class HelpSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    about: { attribute: false },
  };

  /** The topics and their words; their headings are one level below the section's. */
  declare content: HelpContent;
  /** The host's About block, if it has one. */
  declare about: HelpAbout | undefined;

  constructor() {
    super();
    this.content = { title: "", subsections: [], newTabNote: "" };
    this.about = undefined;
  }

  protected override render(): unknown {
    const below = nextHeadingLevel(this.headingLevel);
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: this.content.title,
      testId: "sheet-section-help",
      content: html`${this.content.subsections.map((topic) => this.#topic(topic, below))}${this.#about(below)}`,
    });
  }

  #topic(topic: HelpSubsection, level: HeadingLevel): unknown {
    return html`<div class=${subsection} data-testid=${topic.testId ?? nothing}>
      ${subheadingTemplate(level, topic.heading)}
      ${topic.text ? html`<p class=${prose}>${topic.text}</p>` : nothing}
      ${
        topic.shortcuts
          ? html`<dl class=${shortcuts}>${topic.shortcuts.map(
              (line) =>
                html`<div class=${shortcut}><dt class=${keys}>${line.keys}</dt><dd class=${action}>${line.description}</dd></div>`,
            )}</dl>`
          : nothing
      }
    </div>`;
  }

  /** One link to a page of the host's own site, left out unless its address passes `isHostLink`. */
  #ownPage(page: HelpAboutLink): unknown {
    return isHostLink(page.href)
      ? html`<p class=${prose}><a class=${link} href=${page.href}>${page.label}</a></p>`
      : nothing;
  }

  #about(level: HeadingLevel): unknown {
    const about = this.about;
    if (about === undefined) {
      return nothing;
    }
    const own = [
      ...(about.homeLink ? [about.homeLink] : []),
      ...(about.links ?? []),
    ];
    return html`<div class=${subsection} data-testid="help-about">
      ${subheadingTemplate(level, about.heading)}
      <p class=${prose}>${about.text}</p>
      ${own.map((page) => this.#ownPage(page))}
      ${
        isWebAddress(about.link.href)
          ? html`<p class=${prose}><a class=${link} href=${about.link.href} target="_blank" rel="noopener noreferrer">${about.link.label}<span class=${visuallyHidden}> ${this.content.newTabNote}</span></a></p>`
          : nothing
      }
    </div>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineHelpSection(): string {
  tag ??= defineUnderFreeName("help", HelpSectionElement);
  return tag;
}
