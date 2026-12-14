// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { drawIcon } from "../lit/drawIcon";
import {
  CHECK_ICON,
  CROSSHAIR_ICON,
  PLUS_ICON,
  STACK_ICON,
  WARNING_ICON,
} from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { icon as iconClass } from "../ui/Icon/Icon.css";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import type { FeatureCardView } from "./featureCardView";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";
import { safeLink } from "./safeLink";

/**
 * The card for one feature, drawn as a private element: an `article` named by
 * the title of the panel it replaces (`labelledBy`), with the feature's lines,
 * class, link, disclaimer and actions. It draws no heading and no close button:
 * the panel has one of each. It holds no copy and reads no layers state: every
 * word is in `view`, looked up by its parent, which is told what a person
 * pressed by the callbacks.
 */
export class FeatureCardElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
    labelledBy: { attribute: false },
    selection: { attribute: false },
  };

  /** What the card says. */
  declare view: FeatureCardView | null;
  /** The id of the title that names the card. Unique on the page. */
  declare labelledBy: string;
  /**
   * Whether the Select toggle is drawn, and whether the feature is in the
   * selected set. Null leaves the toggle out: the host gave no store, or the
   * feature is not a feed layer's.
   */
  declare selection: { readonly selected: boolean } | null;
  /** Called when a person asks to see the feature on the map. */
  showOnMap: (() => void) | undefined = undefined;
  /** Called when a person presses the affected-area button, which shows the area or hides it. */
  toggleDetail: (() => void) | undefined = undefined;
  /** Called when a person presses Select, which selects the feature or deselects it. */
  toggleSelection: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.view = null;
    this.labelledBy = "";
    this.selection = null;
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<article
      class=${styles.card}
      aria-labelledby=${this.labelledBy}
      data-testid="feature-card"
    >
      <p class=${styles.muted}>${view.layerName}</p>
      ${this.classLine(view)}
      <div class=${styles.cardLines} data-testid="feature-card-lines">${view.lines.map((line) => html`<p class=${styles.cardLine}><bdi>${line}</bdi></p>`)}</div>
      ${this.link(view)}
      ${
        view.disclaimer
          ? html`<p class=${styles.disclaimer} data-testid="feature-card-disclaimer">${drawIcon(WARNING_ICON, iconClass)}${view.disclaimer}</p>`
          : nothing
      }
      <div class=${styles.cardActions}>
        ${buttonTemplate({
          variant: "secondary",
          label: view.showOnMap,
          icon: CROSSHAIR_ICON,
          testId: "feature-card-show",
          onClick: () => this.showOnMap?.(),
        })}
        ${
          view.detail
            ? buttonTemplate({
                variant: "secondary",
                label: view.detail.label,
                icon: STACK_ICON,
                busy: view.detail.busy,
                testId: "feature-card-detail",
                onClick: () => this.toggleDetail?.(),
              })
            : nothing
        }
        ${this.selectToggle(view)}
      </div>
      ${view.note ? html`<p class=${styles.muted}>${view.note}</p>` : nothing}
    </article>`;
  }

  /** The Select toggle: pressed while the feature is selected, with a check in place of the plus as a second signal. */
  private selectToggle(view: FeatureCardView): unknown {
    const { selection } = this;
    if (selection === null) {
      return nothing;
    }
    return buttonTemplate({
      variant: "secondary",
      label: view.select,
      icon: selection.selected ? CHECK_ICON : PLUS_ICON,
      pressed: selection.selected,
      testId: "feature-card-select",
      onClick: () => this.toggleSelection?.(),
    });
  }

  /** The glyph the map draws for the feature, with the words for its class. */
  private classLine(view: FeatureCardView): unknown {
    const { classLine } = view;
    if (classLine === null) {
      return nothing;
    }
    return html`<p class=${styles.cardLevel} data-testid="feature-card-class">${glyphTemplate(classLine.glyph, `${hatchPrefix(this.labelledBy)}-class`)}${classLine.text}</p>`;
  }

  /** The provider's link, only when its address passes `safeLink`. */
  private link(view: FeatureCardView): unknown {
    const { link } = view;
    if (link === null) {
      return nothing;
    }
    const href = safeLink(link.address);
    if (href === null) {
      return nothing;
    }
    return html`<a
      class=${styles.cardLink}
      href=${href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="feature-card-link"
    >${link.label}<span class=${visuallyHidden}> ${link.opensInNewTab}</span></a>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineFeatureCard(): string {
  tag ??= defineUnderFreeName("feature-card", FeatureCardElement);
  return tag;
}
