// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { DOWNLOAD_SIMPLE_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { prose } from "../Section/Section.css";
import { SectionElement } from "../Section/SectionElement";
import { sectionTemplate } from "../Section/sectionTemplate";
import type { ExportContent } from "./exportContent";

/**
 * The Save image section, drawn as a private element: a `section` named by its
 * heading, what the button saves, the button and, after a failed save, a note.
 * It holds no copy and makes no image: every word of `content` is looked up by
 * its parent, which owns the map, the announcements and whether a save is under
 * way, and is told when a person presses the button by the `save` callback.
 */
export class ExportSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    busy: { attribute: false },
    disabled: { attribute: false },
    failed: { attribute: false },
  };

  /** The section's words. */
  declare content: ExportContent;
  /** Whether an image is being made: the button shows it and ignores a press. */
  declare busy: boolean;
  /** Whether there is no map to save yet: the button is `aria-disabled` and ignores a press. */
  declare disabled: boolean;
  /** Whether the last save failed, which shows the note. */
  declare failed: boolean;
  /** Called when a person presses the button, unless it is busy or disabled; a press with none set does nothing. */
  save: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.content = { title: "", description: "", save: "", error: "" };
    this.busy = false;
    this.disabled = false;
    this.failed = false;
  }

  protected override render(): unknown {
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: this.content.title,
      testId: "sheet-section-export",
      content: html`<p class=${prose}>${this.content.description}</p>
        ${buttonTemplate({
          variant: "secondary",
          label: this.content.save,
          icon: DOWNLOAD_SIMPLE_ICON,
          busy: this.busy,
          disabled: this.disabled,
          testId: "save-image-button",
          onClick: () => this.save?.(),
        })}
        ${
          this.failed
            ? html`<p class=${prose} data-testid="export-error">${this.content.error}</p>`
            : nothing
        }`,
    });
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineExportSection(): string {
  tag ??= defineUnderFreeName("export", ExportSectionElement);
  return tag;
}
