// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { isSitePath, isWebAddress } from "../../ui/linkAddress";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { type HeadingLevel, nextHeadingLevel } from "../Section/headingLevel";
import { link, prose, subsection } from "../Section/Section.css";
import {
  sectionTemplate,
  subheadingTemplate,
} from "../Section/sectionTemplate";
import { action, keys, shortcut, shortcuts } from "./HelpSection.css";
import type { HelpAbout } from "./helpAbout";
import type { HelpContent, HelpSubsection } from "./helpContent";

/**
 * Help, drawn as a private element: a `section` named by its heading, the
 * topics of its `content` and, when the host gave one, the About block. It holds
 * no copy of its own: every word of `content` is looked up by its parent, and
 * the About block is the host's. The About links are drawn only for an address
 * that passes `isWebAddress` or `isSitePath` here, where they are written.
 */
export class HelpSectionElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    headingId: { attribute: false },
    headingLevel: { attribute: false },
    content: { attribute: false },
    about: { attribute: false },
  };

  /** The heading's id, which names the section. Unique on the page. */
  declare headingId: string;
  /** The heading level; the topics' headings are one below it. */
  declare headingLevel: HeadingLevel;
  /** The topics and their words. */
  declare content: HelpContent;
  /** The host's About block, if it has one. */
  declare about: HelpAbout | undefined;
  /** Called when a person asks for the tour. Whether the button is drawn follows `content`; a click with none set does nothing. */
  startTour: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.headingId = "";
    this.headingLevel = 3;
    this.content = { title: "", subsections: [], newTabNote: "" };
    this.about = undefined;
  }

  /** The section's heading, which a parent may focus. Null before it is drawn. */
  get heading(): HTMLHeadingElement | null {
    const headings =
      this.querySelectorAll<HTMLHeadingElement>("h2, h3, h4, h5, h6");
    return Array.from(headings).find(({ id }) => id === this.headingId) ?? null;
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
      ${
        topic.tourAction
          ? html`<div>${buttonTemplate({
              variant: "secondary",
              label: topic.tourAction,
              onClick: () => this.startTour?.(),
            })}</div>`
          : nothing
      }
    </div>`;
  }

  #about(level: HeadingLevel): unknown {
    const about = this.about;
    if (about === undefined) {
      return nothing;
    }
    const home = about.homeLink;
    return html`<div class=${subsection} data-testid="help-about">
      ${subheadingTemplate(level, about.heading)}
      <p class=${prose}>${about.text}</p>
      ${
        home && (isSitePath(home.href) || isWebAddress(home.href))
          ? html`<p class=${prose}><a class=${link} href=${home.href}>${home.label}</a></p>`
          : nothing
      }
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
