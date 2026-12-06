// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import type {
  FeatureChoiceRow,
  FeatureChoicesView,
} from "./featureChoicesView";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";

/**
 * The list a tap opens when it finds several features together, drawn as a
 * private element: a `section` named by the title of the panel it replaces
 * (`labelledBy`), with one plain button for each feature. It draws no heading
 * and no close button: the panel has one of each. It holds no copy and reads no
 * layers state: every word is in `view`, and a person's choice reaches the
 * parent by index through `choose`.
 */
export class FeatureChoicesElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
    labelledBy: { attribute: false },
  };

  /** What the list says. */
  declare view: FeatureChoicesView | null;
  /** The id of the title that names the list. Unique on the page. */
  declare labelledBy: string;
  /** Called with the position of the row a person chose, in `view.rows`. */
  choose: ((index: number) => void) | undefined = undefined;

  constructor() {
    super();
    this.view = null;
    this.labelledBy = "";
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<section
      class=${styles.card}
      aria-labelledby=${this.labelledBy}
      data-testid="feature-choices"
    >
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
      >${glyph ? glyphTemplate(glyph, `${hatchPrefix(this.labelledBy)}-${index}`) : nothing}<span class=${styles.rowText}><span class=${styles.rowTitle}><bdi>${title}</bdi></span><span class=${styles.rowSecondary}>${layerName}</span></span><span class=${visuallyHidden}>, ${view.openDetails}</span></button>
    </li>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineFeatureChoices(): string {
  tag ??= defineUnderFreeName("feature-choices", FeatureChoicesElement);
  return tag;
}
