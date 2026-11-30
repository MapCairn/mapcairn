// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { surface } from "../../ui/Surface/Surface.css";
import { actions, card, heading, progress, text } from "./TourCard.css";
import type { TourCardAction, TourCardContent } from "./tourCardContent";

let headings = 0;

/**
 * The tour card, drawn as a private element: a `section` named by its heading,
 * not a dialog, with the progress, the text and a row of buttons. The heading
 * can take script focus (`tabindex="-1"`) and is the same node on every draw,
 * so focus on it survives a new step.
 *
 * It holds no copy and keeps no tour state: its parent hands it the words and
 * the buttons (`tourCardContent`) and is told by the callback properties what a
 * person did. Escape inside the card calls `dismiss` and prevents the default,
 * so the app's own Escape does not also close a surface. It takes no focus
 * itself, because the welcome card must not; the parent focuses `heading` when
 * a request for it arrives.
 */
export class TourCardElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
  };

  /** Every word of the card and its buttons. */
  declare content: TourCardContent;

  /** Called by the button that takes the tour. */
  take: (() => void) | undefined = undefined;
  /** Called by Next and Finish. */
  next: (() => void) | undefined = undefined;
  /** Called by Skip, Skip tour and Close, and by Escape inside the card. */
  dismiss: (() => void) | undefined = undefined;

  /** Named by the element's own tag, which is free of every other copy's. */
  readonly #headingId = `${this.localName}-heading-${++headings}`;

  constructor() {
    super();
    this.content = { heading: "", text: "", progress: null, buttons: [] };
  }

  /** The heading, once the card has drawn it, else null. */
  get heading(): HTMLElement | null {
    return this.querySelector<HTMLElement>("h2");
  }

  protected override render(): unknown {
    const { content } = this;
    return html`<section
      aria-labelledby=${this.#headingId}
      class=${`${surface({ variant: "floating", radius: "control" })} ${card}`}
      data-testid="tour-card"
      @keydown=${this.#onKeyDown}
    >
      <h2 id=${this.#headingId} tabindex="-1" class=${heading}>${content.heading}</h2>
      ${content.progress === null ? nothing : html`<p class=${progress}>${content.progress}</p>`}
      <p class=${text}>${content.text}</p>
      <div class=${actions}>
        ${content.buttons.map((button) =>
          buttonTemplate({
            variant: button.variant,
            label: button.label,
            onClick: () => this.#press(button.action),
          }),
        )}
      </div>
    </section>`;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      this.dismiss?.();
    }
  };

  #press(action: TourCardAction): void {
    switch (action) {
      case "take":
        this.take?.();
        return;
      case "next":
        this.next?.();
        return;
      case "dismiss":
        this.dismiss?.();
        return;
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineTourCard(): string {
  tag ??= defineUnderFreeName("tour", TourCardElement);
  return tag;
}
