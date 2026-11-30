// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { drawIcon } from "../lit/drawIcon";
import {
  ARROW_LEFT_ICON,
  CROSSHAIR_ICON,
  STACK_ICON,
  WARNING_ICON,
  X_ICON,
} from "../lit/icons.generated";
import { defineUnderFreeName } from "../lit/PrivateElement";
import { SectionElement } from "../panels/Section/SectionElement";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { icon as iconClass } from "../ui/Icon/Icon.css";
import { iconButtonTemplate } from "../ui/IconButton/iconButtonTemplate";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import {
  type CardHeadingLevel,
  cardHeadingTemplate,
} from "./cardHeadingTemplate";
import type { FeatureCardView } from "./featureCardView";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";
import { safeLink } from "./safeLink";

/**
 * The card for one feature, drawn as a private element: an `article` named by
 * its heading with the feature's lines, class, link, disclaimer and actions. It
 * holds no copy and reads no layers state: every word is in `view`, looked up
 * by its parent, which is told what a person pressed by the callbacks.
 */
export class FeatureCardElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    view: { attribute: false },
  };

  /** The level of the card's heading, below the heading of the section that holds it. */
  declare headingLevel: CardHeadingLevel;
  /** What the card says. */
  declare view: FeatureCardView | null;
  /** Called when a person closes the card. */
  close: (() => void) | undefined = undefined;
  /** Called when a person goes back to the list; the button exists only when `view.back` is set. */
  back: (() => void) | undefined = undefined;
  /** Called when a person asks to see the feature on the map. */
  showOnMap: (() => void) | undefined = undefined;
  /** Called when a person presses the affected-area button, which shows the area or hides it. */
  toggleDetail: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.view = null;
  }

  protected override render(): unknown {
    const { view } = this;
    if (view === null) {
      return nothing;
    }
    return html`<article
      class=${styles.card}
      aria-labelledby=${this.headingId}
      data-testid="feature-card"
    >
      <div class=${styles.cardHeader}>
        ${cardHeadingTemplate({
          level: this.headingLevel,
          id: this.headingId,
          testId: "feature-card-heading",
          content: html`<bdi>${view.title}</bdi>`,
        })}
        ${iconButtonTemplate({
          label: view.close,
          icon: X_ICON,
          size: "compact",
          testId: "feature-card-close",
          onClick: () => this.close?.(),
        })}
      </div>
      <p class=${styles.muted}>${view.layerName}</p>
      ${this.classLine(view)}
      ${view.lines.map((line) => html`<p class=${styles.cardLine}><bdi>${line}</bdi></p>`)}
      ${this.link(view)}
      ${
        view.disclaimer
          ? html`<p class=${styles.disclaimer} data-testid="feature-card-disclaimer">${drawIcon(WARNING_ICON, iconClass)}${view.disclaimer}</p>`
          : nothing
      }
      <div class=${styles.cardActions}>
        ${
          view.back
            ? buttonTemplate({
                variant: "quiet",
                label: view.back,
                icon: ARROW_LEFT_ICON,
                mirrorInRtl: true,
                testId: "feature-card-back",
                onClick: () => this.back?.(),
              })
            : nothing
        }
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
      </div>
      ${view.note ? html`<p class=${styles.muted}>${view.note}</p>` : nothing}
    </article>`;
  }

  /** The glyph the map draws for the feature, with the words for its class. */
  private classLine(view: FeatureCardView): unknown {
    const { classLine } = view;
    if (classLine === null) {
      return nothing;
    }
    return html`<p class=${styles.cardLevel} data-testid="feature-card-class">${glyphTemplate(classLine.glyph, `${hatchPrefix(this.headingId)}-class`)}${classLine.text}</p>`;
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
