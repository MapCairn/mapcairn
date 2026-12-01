// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { html as staticHtml } from "lit/static-html.js";
import { drawIcon } from "../../lit/drawIcon";
import { FocusClaim } from "../../lit/focusClaim";
import {
  CHECK_ICON,
  COPY_ICON,
  MAP_PIN_AREA_ICON,
  MAP_PIN_ICON,
  TRASH_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import type { AddressState } from "../../tools/PinCard/pinCardSession";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { nextHeadingLevel } from "../Section/headingLevel";
import { prose } from "../Section/Section.css";
import { SectionElement } from "../Section/SectionElement";
import { headingTag, sectionTemplate } from "../Section/sectionTemplate";
import * as styles from "./PinSection.css";
import type { PinCardView, PinSectionContent } from "./pinSectionContent";

/**
 * The Pin section, drawn as a private element: a `section` named by its
 * heading, a button that drops a pin at the centre of the map and, while a pin
 * is on the map, a note and the pin's card. The card is drawn by this element,
 * not by one of its own, so what a parent asks of it (`focusCard`) is there as
 * soon as the section has drawn.
 *
 * The card has the coordinates as selectable text, Copy coordinates and Clear
 * pin, and an address lookup that a person starts: nothing is sent until Look
 * up address is pressed. It holds no copy and decides nothing: every word of
 * `content` is looked up by its parent, which also keeps the lookup, the copy
 * and what each says aloud, hands this element what the card shows as `pin`,
 * and is told what a person did by the callback properties. The element does
 * the work that is about where focus is: a found address takes focus when the
 * button it replaces had it, and Clear pin moves focus to the section's heading
 * before the card goes.
 */
export class PinSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    pin: { attribute: false },
  };

  /** The section's words, and the card's. */
  declare content: PinSectionContent;
  /** What the card shows, or undefined while there is no pin on the map. */
  declare pin: PinCardView | undefined;

  /** Called when a person presses Drop pin at map centre. */
  dropPin: (() => void) | undefined = undefined;
  /** Called when a person presses Look up address or Try again, unless the lookup is under way. */
  lookUp: (() => void) | undefined = undefined;
  /** Called when a person presses Copy coordinates. */
  copy: (() => void) | undefined = undefined;
  /** Called when a person presses Clear pin, after focus went to the section's heading. */
  clear: (() => void) | undefined = undefined;
  /**
   * Called once for each address or "no address" the card has drawn, with
   * whether focus went to it, so that the parent says it aloud when it did not.
   */
  addressShown:
    | ((address: AddressState, focused: boolean) => void)
    | undefined = undefined;

  /** What the card last drew for the address, so an answer is told once. */
  #arrived: string | undefined = undefined;
  readonly #claim = new FocusClaim();
  /** Set when Look up address is pressed, until the answer is drawn. */
  #pressed = false;

  constructor() {
    super();
    this.content = {
      title: "",
      drop: "",
      note: "",
      card: {
        heading: "",
        lookUp: "",
        tryAgain: "",
        lookingUp: "",
        lookupFailed: "",
        lookupNote: "",
        noAddress: "",
        copy: "",
        copied: "",
        copyFailed: "",
        clear: "",
      },
    };
    this.pin = undefined;
  }

  /** Moves focus to the card's heading without scrolling; does nothing while there is no card. */
  focusCard(): void {
    this.querySelector<HTMLElement>('[data-testid="pin-card-heading"]')?.focus({
      preventScroll: true,
    });
  }

  protected override updated(): void {
    const arrived = this.#arrival();
    if (arrived === this.#arrived) {
      return;
    }
    this.#arrived = arrived;
    if (arrived !== undefined) {
      this.#addressDrawn();
    }
  }

  protected override render(): unknown {
    const { content, pin } = this;
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: content.title,
      testId: "sheet-section-pin",
      content: html`${buttonTemplate({
        variant: "secondary",
        label: content.drop,
        icon: MAP_PIN_ICON,
        testId: "drop-pin-button",
        onClick: () => this.dropPin?.(),
      })}${pin === undefined ? nothing : html`<p class=${prose} data-testid="pin-note">${content.note}</p>${this.#card(pin)}`}`,
    });
  }

  /** The key of the address the card shows, or undefined while it shows none. */
  #arrival(): string | undefined {
    const address = this.pin?.address;
    if (address?.status === "found") {
      return `found:${address.text}`;
    }
    return address?.status === "none" ? "none" : undefined;
  }

  /**
   * The lookup button gives way to the address. When focus was on it (or it
   * was pressed and a browser gave it no focus) and focus has been left with
   * nothing, focus moves to the address, which a screen reader reads;
   * otherwise the parent says the address aloud.
   */
  #addressDrawn(): void {
    const shown = this.pin?.address;
    const drawn = this.querySelector<HTMLElement>(
      '[data-testid="pin-address"]',
    );
    const mine = this.#claim.settle(this.#pressed);
    this.#pressed = false;
    const focused = mine && drawn !== null;
    if (focused) {
      drawn.focus();
    }
    if (shown !== undefined) {
      this.addressShown?.(shown, focused);
    }
  }

  /** A browser blurs the focused button as the render takes it off the page, so the claim follows the render. */
  protected override update(changed: PropertyValues): void {
    this.#claim.during(() => super.update(changed));
  }

  #clear(): void {
    this.heading?.focus({ preventScroll: true });
    this.clear?.();
  }

  #card(pin: PinCardView): unknown {
    const { card } = this.content;
    const tag = headingTag(nextHeadingLevel(this.headingLevel));
    return html`<div class=${styles.card} data-testid="pin-card">
      ${staticHtml`<${tag} tabindex="-1" class=${styles.cardHeading} data-testid="pin-card-heading">${card.heading}</${tag}>`}
      <p class=${styles.coordinates} data-testid="pin-coordinates"><bdi dir="ltr" translate="no">${pin.coordinates}</bdi></p>
      ${this.#address(pin)}${this.#lookup(pin)}
      <div class=${styles.actions}>
        ${
          pin.canCopy
            ? buttonTemplate({
                variant: "secondary",
                label: card.copy,
                icon: COPY_ICON,
                testId: "pin-copy",
                onClick: () => this.copy?.(),
              })
            : nothing
        }${buttonTemplate({
          variant: "quiet",
          label: card.clear,
          icon: TRASH_ICON,
          testId: "pin-clear",
          onClick: () => this.#clear(),
        })}
      </div>
      ${this.#copyFeedback(pin)}
    </div>`;
  }

  #address({ address }: PinCardView): unknown {
    if (address.status !== "found" && address.status !== "none") {
      return nothing;
    }
    return html`<p class=${styles.address} tabindex="-1" data-testid="pin-address">${
      address.status === "found"
        ? html`<bdi>${address.text}</bdi>`
        : this.content.card.noAddress
    }</p>`;
  }

  #lookup({ address, canLookUp }: PinCardView): unknown {
    const { card } = this.content;
    const status = address.status;
    if (!canLookUp || status === "found" || status === "none") {
      return nothing;
    }
    const noteId = `${this.headingId}-lookup-note`;
    return html`<div
      class=${styles.lookup}
      @focusin=${() => this.#claim.gained()}
      @focusout=${() => this.#claim.lost()}
    >
      ${buttonTemplate({
        variant: "secondary",
        label: status === "error" ? card.tryAgain : card.lookUp,
        icon: MAP_PIN_AREA_ICON,
        busy: status === "loading",
        describedBy: noteId,
        testId: status === "error" ? "pin-lookup-retry" : "pin-lookup",
        onClick: () => {
          this.#pressed = true;
          this.lookUp?.();
        },
      })}${
        status === "loading"
          ? html`<p class=${styles.address} data-testid="pin-address-loading">${card.lookingUp}</p>`
          : nothing
      }${
        status === "error"
          ? html`<p class=${styles.feedback} data-testid="pin-address-error">${drawIcon(WARNING_ICON, `${iconClass} ${styles.feedbackError}`)}${card.lookupFailed}</p>`
          : nothing
      }
      <p class=${styles.note} id=${noteId} data-testid="pin-lookup-note">${card.lookupNote}</p>
    </div>`;
  }

  #copyFeedback({ copy }: PinCardView): unknown {
    const { card } = this.content;
    if (copy === "copied") {
      return html`<p class=${styles.feedback} data-testid="pin-copy-feedback">${drawIcon(CHECK_ICON, `${iconClass} ${styles.feedbackOk}`)}${card.copied}</p>`;
    }
    if (copy === "failed") {
      return html`<p class=${styles.feedback} data-testid="pin-copy-feedback">${drawIcon(WARNING_ICON, `${iconClass} ${styles.feedbackError}`)}${card.copyFailed}</p>`;
    }
    return nothing;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function definePinSection(): string {
  tag ??= defineUnderFreeName("pin", PinSectionElement);
  return tag;
}
