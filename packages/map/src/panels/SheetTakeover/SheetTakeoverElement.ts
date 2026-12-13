// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import type { SheetTakeover } from "../../chrome/Sheet/sheetBody";
import { defineFound, type FoundElement } from "../../layers/FoundElement";
import { ComposedElements } from "../../lit/composedElements";
import { ARROW_LEFT_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import type { Announce } from "../../ui/LiveRegion/announcer";
import {
  definePinCard,
  type PinCardElement,
} from "../PinSection/PinCardElement";
import { createPinCardBinding } from "../PinSection/pinCardBinding";
import { elementHost } from "../Section/Section.css";
import * as styles from "./SheetTakeover.css";

/** What is kept while the pin's card is drawn. */
interface BoundPin {
  readonly element: PinCardElement;
  readonly binding: ReturnType<typeof createPinCardBinding>;
}

/**
 * What replaces the panel's content, below its title, drawn as a private
 * element: the way back, then the card or list of what the layers found, or the
 * pin's card. It draws what its parent hands it and looks nothing up.
 */
export class SheetTakeoverElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    takeover: { attribute: false },
    labelledBy: { attribute: false },
    messages: { attribute: false },
  };

  /** What is shown, or null before the parent has handed it over. */
  declare takeover: SheetTakeover | null;
  /** The id of the panel's title, which names what is shown. */
  declare labelledBy: string;
  /** The active catalogue, or null before the parent has handed it over. */
  declare messages: MessageCatalogue | null;

  /** Says what happened, through the page's one live region. */
  announce: Announce = () => {};

  readonly #composed = new ComposedElements();
  #pin: BoundPin | undefined;

  constructor() {
    super();
    this.takeover = null;
    this.labelledBy = "";
    this.messages = null;
  }

  /**
   * Answers a tap on the map once what it found has drawn, having `focus` put
   * focus on what names it. The parent calls this after its own work for the
   * same change, as it does for the content.
   */
  arrive(focus: () => void): void {
    void this.updateComplete.then(() => {
      if (this.isConnected) {
        this.#composed.get<FoundElement>("found")?.answerTap(focus);
      }
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#releasePin();
  }

  /** Resolves when this and everything it composes have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    await this.#composed.settled();
    return done;
  }

  protected override render(): unknown {
    this.#composed.begin();
    const drawn = this.#draw();
    this.#composed.end();
    if (this.#composed.get("pin") === undefined) {
      this.#releasePin();
    }
    return drawn;
  }

  #draw(): unknown {
    const { takeover, messages } = this;
    if (takeover === null || messages === null) {
      return nothing;
    }
    const { back } = takeover;
    return html`<div class=${styles.takeover} data-testid="sheet-takeover">${
      back
        ? buttonTemplate({
            variant: "quiet",
            label: back.label,
            icon: ARROW_LEFT_ICON,
            mirrorInRtl: true,
            className: styles.back,
            testId: "sheet-back",
            onClick: back.press,
          })
        : nothing
    }${this.#found(takeover, messages)}${this.#pinCard(takeover, messages)}</div>`;
  }

  #found({ found }: SheetTakeover, messages: MessageCatalogue): unknown {
    if (found === undefined) {
      return nothing;
    }
    const element = this.#composed.take<FoundElement>("found", defineFound);
    element.className = elementHost;
    element.labelledBy = this.labelledBy;
    element.layers = found.layers;
    element.messages = messages;
    element.formatters = found.formatters;
    element.geometry = found.geometry;
    element.map = found.map;
    element.selection = found.selection ?? null;
    element.announce = this.announce;
    element.onShowOnMap = found.onShowOnMap;
    return element;
  }

  #pinCard({ pin }: SheetTakeover, messages: MessageCatalogue): unknown {
    if (pin === undefined) {
      return nothing;
    }
    const element = this.#composed.take<PinCardElement>("pin", definePinCard);
    element.className = elementHost;
    if (this.#pin?.element !== element) {
      this.#releasePin();
      this.#pin = {
        element,
        binding: createPinCardBinding(() => this.requestUpdate()),
      };
    }
    this.#pin.binding.draw(element, pin, {
      headingId: this.labelledBy,
      messages,
      announce: this.announce,
    });
    return element;
  }

  #releasePin(): void {
    this.#pin?.binding.dispose?.();
    this.#pin = undefined;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSheetTakeover(): string {
  tag ??= defineUnderFreeName("sheet-takeover", SheetTakeoverElement);
  return tag;
}
