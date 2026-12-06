// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { drawIcon } from "../../lit/drawIcon";
import { FocusClaim } from "../../lit/focusClaim";
import {
  CHECK_ICON,
  COPY_ICON,
  MAP_PIN_AREA_ICON,
  TRASH_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import type { AddressState } from "../../tools/PinCard/pinCardSession";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import * as styles from "./PinSection.css";
import type { PinCardContent, PinCardView } from "./pinSectionContent";

/**
 * The pin's card, drawn as a private element in place of the panel's content:
 * an `article` named by the panel's title (`labelledBy`), so it draws no heading
 * and no close button of its own.
 *
 * The card has the coordinates as selectable text, Copy coordinates and Clear
 * pin, and an address lookup that a person starts: nothing is sent until Look
 * up address is pressed. It holds no copy and decides nothing: every word of
 * `content` is looked up by its parent, which also keeps the lookup, the copy
 * and what each says aloud, hands this element what the card shows as `pin`,
 * and is told what a person did by the callback properties. A found address
 * takes focus when the button it replaces had it.
 */
export class PinCardElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    labelledBy: { attribute: false },
    content: { attribute: false },
    pin: { attribute: false },
  };

  /** The id of the title that names the card. Unique on the page. */
  declare labelledBy: string;
  /** The card's words, or null before the parent has handed them over. */
  declare content: PinCardContent | null;
  /** What the card shows, or undefined while there is no pin on the map. */
  declare pin: PinCardView | undefined;

  /** Called when a person presses Look up address or Try again, unless the lookup is under way. */
  lookUp: (() => void) | undefined = undefined;
  /** Called when a person presses Copy coordinates. */
  copy: (() => void) | undefined = undefined;
  /** Called when a person presses Clear pin. */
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
    this.labelledBy = "";
    this.content = null;
    this.pin = undefined;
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
    if (content === null || pin === undefined) {
      return nothing;
    }
    return html`<article
      class=${styles.card}
      aria-labelledby=${this.labelledBy}
      data-testid="pin-card"
    >
      <p class=${styles.coordinates} data-testid="pin-coordinates"><bdi dir="ltr" translate="no">${pin.coordinates}</bdi></p>
      ${this.#address(content, pin)}${this.#lookup(content, pin)}
      <div class=${styles.actions}>
        ${
          pin.canCopy
            ? buttonTemplate({
                variant: "secondary",
                label: content.copy,
                icon: COPY_ICON,
                testId: "pin-copy",
                onClick: () => this.copy?.(),
              })
            : nothing
        }${buttonTemplate({
          variant: "quiet",
          label: content.clear,
          icon: TRASH_ICON,
          testId: "pin-clear",
          onClick: () => this.clear?.(),
        })}
      </div>
      ${this.#copyFeedback(content, pin)}
    </article>`;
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

  #address(content: PinCardContent, { address }: PinCardView): unknown {
    if (address.status !== "found" && address.status !== "none") {
      return nothing;
    }
    return html`<p class=${styles.address} tabindex="-1" data-testid="pin-address">${
      address.status === "found"
        ? html`<bdi>${address.text}</bdi>`
        : content.noAddress
    }</p>`;
  }

  #lookup(
    content: PinCardContent,
    { address, canLookUp }: PinCardView,
  ): unknown {
    const status = address.status;
    if (!canLookUp || status === "found" || status === "none") {
      return nothing;
    }
    const noteId = `${this.labelledBy}-lookup-note`;
    return html`<div
      class=${styles.lookup}
      @focusin=${() => this.#claim.gained()}
      @focusout=${() => this.#claim.lost()}
    >
      ${buttonTemplate({
        variant: "secondary",
        label: status === "error" ? content.tryAgain : content.lookUp,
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
          ? html`<p class=${styles.address} data-testid="pin-address-loading">${content.lookingUp}</p>`
          : nothing
      }${
        status === "error"
          ? html`<p class=${styles.feedback} data-testid="pin-address-error">${drawIcon(WARNING_ICON, `${iconClass} ${styles.feedbackError}`)}${content.lookupFailed}</p>`
          : nothing
      }
      <p class=${styles.note} id=${noteId} data-testid="pin-lookup-note">${content.lookupNote}</p>
    </div>`;
  }

  #copyFeedback(content: PinCardContent, { copy }: PinCardView): unknown {
    if (copy === "copied") {
      return html`<p class=${styles.feedback} data-testid="pin-copy-feedback">${drawIcon(CHECK_ICON, `${iconClass} ${styles.feedbackOk}`)}${content.copied}</p>`;
    }
    if (copy === "failed") {
      return html`<p class=${styles.feedback} data-testid="pin-copy-feedback">${drawIcon(WARNING_ICON, `${iconClass} ${styles.feedbackError}`)}${content.copyFailed}</p>`;
    }
    return nothing;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function definePinCard(): string {
  tag ??= defineUnderFreeName("pin-card", PinCardElement);
  return tag;
}
