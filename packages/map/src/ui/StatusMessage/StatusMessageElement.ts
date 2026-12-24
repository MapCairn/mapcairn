// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import {
  CHECK_CIRCLE_ICON,
  INFO_ICON,
  WARNING_ICON,
  X_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../Button/buttonTemplate";
import { icon as iconClass } from "../Icon/Icon.css";
import { iconButtonTemplate } from "../IconButton/iconButtonTemplate";
import { surface } from "../Surface/Surface.css";
import {
  controls,
  messageText,
  statusIcon,
  statusMessage,
} from "./StatusMessage.css";

/** The shortest time a message that dismisses itself stays on screen. */
const MIN_AUTO_DISMISS_MS = 6000;

/** The kind of message. Errors never dismiss themselves. */
export type StatusMessageVariant = "info" | "success" | "error";

const ICONS: Record<StatusMessageVariant, IconDrawing> = {
  info: INFO_ICON,
  success: CHECK_CIRCLE_ICON,
  error: WARNING_ICON,
};

/**
 * A toast or banner, drawn as a private element: an icon, text and a dismiss
 * button, so the variant is never conveyed by color alone. It is the one
 * visible live region besides the hidden announcer: `role="status"` for info
 * and success, `role="alert"` for errors. The role sits on the text only, so a
 * screen reader never reads the Retry and Dismiss buttons as part of the
 * message. The role element is drawn empty and filled two frames after the
 * element has joined the page, because a live region that already holds its
 * text when it is inserted is often not announced.
 *
 * It draws one box, which carries `data-status-message`, `data-testid` and
 * the parent's extra class, and its own host adds no box (`display: contents`
 * is the parent's to set), so the chrome reads the box as a child of the slot.
 *
 * When it leaves the page while focus is inside it (Dismiss, or an action
 * that ends the condition), focus returns to the element it came from, or to
 * the stop `focusFallback` runs when that element is gone, cannot take focus,
 * or focus came from the page, so a keyboard person keeps their place. Without
 * a fallback focus is left where it is. Focus is left alone if it was
 * elsewhere.
 *
 * Errors stay until dismissed. Other messages call `onDismiss` after the delay
 * once, and the countdown pauses while the pointer is over the message or
 * focus is inside it, then resumes with the time left. It holds no timer
 * while it is off the page, and a message that has run out does not count
 * again.
 */
export class StatusMessageElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    variant: { attribute: false },
    text: { attribute: false },
    actionLabel: { attribute: false },
    dismissLabel: { attribute: false },
    testId: { attribute: false },
    boxClass: { attribute: false },
  };

  /** `info` and `success` are polite status messages; `error` is an alert. */
  declare variant: StatusMessageVariant;
  /** The message text. Keep it short and specific. */
  declare text: string;
  /** The label of the optional action, such as "Retry". Without one no action is drawn. */
  declare actionLabel: string | undefined;
  /** The accessible name of the dismiss button. */
  declare dismissLabel: string;
  /** The box's `data-testid`. */
  declare testId: string | undefined;
  /** A class the parent adds to the box, to override its recipe. */
  declare boxClass: string | undefined;

  /**
   * How long an `info` or `success` message stays before `onDismiss` is
   * called. Values under 6000 are raised to 6000. Ignored for errors. Read
   * when the countdown first starts: later changes have no effect.
   */
  autoDismissMs: number = MIN_AUTO_DISMISS_MS;
  /** Called when the person dismisses the message, and when it times out. */
  onDismiss: (() => void) | undefined = undefined;
  /** Called by the action. It does not dismiss the message. */
  onAction: (() => void) | undefined = undefined;
  /** Moves focus to a stable stop when the message goes with focus inside it and its origin cannot take it back. */
  focusFallback: (() => void) | undefined = undefined;

  #ready = false;
  #fill: number | undefined;
  #hovered = false;
  #focused = false;
  #expired = false;
  #remaining: number | undefined;
  #startedAt = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #cameFrom: HTMLElement | null = null;
  #blurredThisTurn = false;

  constructor() {
    super();
    this.variant = "info";
    this.text = "";
    this.actionLabel = undefined;
    this.dismissLabel = "";
    this.testId = undefined;
    this.boxClass = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this.#syncCountdown();
      this.#scheduleFill();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopCountdown();
    if (this.#fill !== undefined) {
      cancelAnimationFrame(this.#fill);
      this.#fill = undefined;
    }
    const heldFocus = this.#focused || this.#blurredThisTurn;
    const origin = this.#cameFrom;
    this.#focused = false;
    this.#blurredThisTurn = false;
    this.#cameFrom = null;
    if (heldFocus) {
      // A move within the page also disconnects the element, and then it stays
      // and keeps focus where the move left it.
      queueMicrotask(() => {
        if (!this.isConnected) {
          this.#returnFocus(origin);
        }
      });
    }
  }

  protected override firstUpdated(): void {
    this.#scheduleFill();
  }

  /**
   * Fills the live region two frames on, so the browser lays the empty one out
   * (and tells assistive technology about it) before it holds any text. A
   * frame that has not come when the element leaves the page is canceled.
   */
  #scheduleFill(): void {
    if (this.#ready || this.#fill !== undefined) {
      return;
    }
    this.#fill = requestAnimationFrame(() => {
      this.#fill = requestAnimationFrame(() => {
        this.#fill = undefined;
        this.#ready = true;
        this.requestUpdate();
      });
    });
  }

  protected override updated(): void {
    this.#syncCountdown();
  }

  protected override render(): unknown {
    const { variant } = this;
    const classes = `${surface({ variant: "floating", radius: "control" })} ${statusMessage({ variant })}`;
    return html`<div
      data-status-message=""
      data-testid=${this.testId ?? nothing}
      class=${this.boxClass ? `${classes} ${this.boxClass}` : classes}
      @mouseenter=${() => this.#setPause({ hovered: true })}
      @mouseleave=${() => this.#setPause({ hovered: false })}
      @focusin=${this.#handleFocusIn}
      @focusout=${this.#handleFocusOut}
    >${drawIcon(ICONS[variant], `${iconClass} ${statusIcon({ variant })}`)}<div
        role=${variant === "error" ? "alert" : "status"}
        class=${messageText}
      >${this.#ready ? this.text : nothing}</div><div class=${controls}>${
        this.actionLabel === undefined
          ? nothing
          : buttonTemplate({
              variant: "quiet",
              label: this.actionLabel,
              onClick: () => this.onAction?.(),
            })
      }${iconButtonTemplate({
        label: this.dismissLabel,
        icon: X_ICON,
        size: "compact",
        onClick: () => this.onDismiss?.(),
      })}</div></div>`;
  }

  readonly #handleFocusIn = (event: FocusEvent): void => {
    const box = event.currentTarget as HTMLElement;
    const origin = event.relatedTarget;
    // A window or tab switch blurs and refocuses with no related target, which
    // must not forget the element focus really came from.
    if (origin instanceof HTMLElement && !box.contains(origin)) {
      this.#cameFrom = origin;
    }
    this.#setPause({ focused: true });
  };

  readonly #handleFocusOut = (event: FocusEvent): void => {
    const box = event.currentTarget as HTMLElement;
    const { relatedTarget } = event;
    if (box.contains(relatedTarget as Node | null)) {
      return;
    }
    if (relatedTarget !== null) {
      this.#cameFrom = null;
      this.#setPause({ focused: false });
      return;
    }
    // A window that loses focus blurs the control with no related target and
    // keeps it as the page's focused one: the message still holds focus.
    if (!document.hasFocus()) {
      return;
    }
    // A browser reports the blur of a focused control that is being taken off
    // the page just before the element goes, so for the rest of this turn the
    // message still counts as the place focus was, and its origin is kept.
    this.#blurredThisTurn = true;
    queueMicrotask(() => {
      this.#blurredThisTurn = false;
      this.#cameFrom = null;
    });
    this.#setPause({ focused: false });
  };

  #setPause(change: { hovered?: boolean; focused?: boolean }): void {
    this.#hovered = change.hovered ?? this.#hovered;
    this.#focused = change.focused ?? this.#focused;
    this.#syncCountdown();
  }

  /**
   * Runs the countdown while an info or success message is on the page, has
   * its text (a hidden tab holds the frames that fill it, and a message must
   * not run out unread) and nothing holds it.
   */
  #syncCountdown(): void {
    const running =
      this.isConnected &&
      this.#ready &&
      !this.#expired &&
      this.variant !== "error" &&
      !this.#hovered &&
      !this.#focused;
    if (!running) {
      this.#stopCountdown();
      return;
    }
    if (this.#timer !== undefined) {
      return;
    }
    this.#remaining ??= Math.max(this.autoDismissMs, MIN_AUTO_DISMISS_MS);
    this.#startedAt = performance.now();
    this.#timer = setTimeout(() => this.#expire(), this.#remaining);
  }

  /** Stops the countdown, keeping the time that is left for when it resumes. */
  #stopCountdown(): void {
    if (this.#timer === undefined) {
      return;
    }
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#remaining = Math.max(
      0,
      (this.#remaining ?? 0) - (performance.now() - this.#startedAt),
    );
  }

  #expire(): void {
    this.#timer = undefined;
    this.#expired = true;
    if (this.isConnected) {
      this.onDismiss?.();
    }
  }

  /** Puts focus back where it came from, or on the fallback stop when it cannot go there. */
  #returnFocus(origin: HTMLElement | null): void {
    origin?.focus();
    if (origin && document.activeElement === origin) {
      return;
    }
    this.focusFallback?.();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineStatusMessage(): string {
  tag ??= defineUnderFreeName("status", StatusMessageElement);
  return tag;
}
