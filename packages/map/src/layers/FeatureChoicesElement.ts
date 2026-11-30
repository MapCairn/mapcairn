// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { X_ICON } from "../lit/icons.generated";
import { defineUnderFreeName } from "../lit/PrivateElement";
import { SectionElement } from "../panels/Section/SectionElement";
import { iconButtonTemplate } from "../ui/IconButton/iconButtonTemplate";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import {
  type CardHeadingLevel,
  cardHeadingTemplate,
} from "./cardHeadingTemplate";
import type {
  FeatureChoiceRow,
  FeatureChoicesView,
} from "./featureChoicesView";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";

/**
 * The list a tap opens when it finds several features together, drawn as a
 * private element: a `section` named by its heading, with one plain button for
 * each feature. It holds no copy and reads no layers state: every word is in
 * `view`, and a person's choice reaches the parent by index through `choose`.
 */
export class FeatureChoicesElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
  };

  /** The level of the list's heading, below the heading of the section that holds it. */
  declare headingLevel: CardHeadingLevel;
  /** What the list says. */
  declare view: FeatureChoicesView | null;
  /** Called with the position of the row a person chose, in `view.rows`. */
  choose: ((index: number) => void) | undefined = undefined;
  /** Called when a person closes the list. */
  close: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.view = null;
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<section
      class=${styles.card}
      aria-labelledby=${this.headingId}
      data-testid="feature-choices"
    >
      <div class=${styles.cardHeader}>
        ${cardHeadingTemplate({
          level: this.headingLevel,
          id: this.headingId,
          testId: "feature-choices-heading",
          content: view.heading,
        })}
        ${iconButtonTemplate({
          label: view.close,
          icon: X_ICON,
          size: "compact",
          testId: "feature-choices-close",
          onClick: () => this.close?.(),
        })}
      </div>
      <p class=${styles.muted}>${view.hint}</p>
      <ul class=${styles.rows}>
        ${repeat(
          view.rows,
          ({ key }) => key,
          (row, index) => this.row(view, row, index),
        )}
      </ul>
    </section>`;
  }

  /** One feature: its glyph when it has one, its title and its layer, and the words that say it opens. */
  private row(
    view: FeatureChoicesView,
    { title, layerName, glyph }: FeatureChoiceRow,
    index: number,
  ): unknown {
    return html`<li class=${styles.rowItem}>
      <button
        type="button"
        class=${styles.row}
        data-testid="feature-choices-row"
        @click=${() => this.choose?.(index)}
      >${glyph ? glyphTemplate(glyph, `${hatchPrefix(this.headingId)}-${index}`) : nothing}<span class=${styles.rowText}><span class=${styles.rowTitle}><bdi>${title}</bdi></span><span class=${styles.rowSecondary}>${layerName}</span></span><span class=${visuallyHidden}>, ${view.openDetails}</span></button>
    </li>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineFeatureChoices(): string {
  tag ??= defineUnderFreeName("feature-choices", FeatureChoicesElement);
  return tag;
}
