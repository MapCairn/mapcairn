// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import { elementHost } from "./StatusMessage.css";
import type {
  StatusMessageElement,
  StatusMessageVariant,
} from "./StatusMessageElement";

export type { StatusMessageVariant } from "./StatusMessageElement";

/** Props for {@link StatusMessage}. */
export interface StatusMessageProps {
  /** `info` and `success` are polite status messages; `error` is an alert. */
  readonly variant: StatusMessageVariant;
  /** The message text. Keep it short and specific. */
  readonly children: string;
  /** Called when the person dismisses the message, and when it times out. */
  readonly onDismiss: () => void;
  /** An optional action, such as "Retry". It does not dismiss the message. */
  readonly action?: { readonly label: string; readonly onClick: () => void };
  /**
   * How long an `info` or `success` message stays before `onDismiss` is
   * called. Values under 6000 are raised to 6000. Ignored for errors.
   * Changing it after mount has no effect; remount with a `key` instead.
   */
  readonly autoDismissMs?: number;
  /** The accessible name of the dismiss button, in the language shown (the catalogue's "ui.dismiss"). */
  readonly dismissLabel: string;
  /**
   * Moves focus to a stable stop, such as the map region. The message calls it
   * when it goes away with focus inside it and the element focus came from
   * cannot take focus. Without it focus is left where it is. The latest
   * function is used.
   */
  readonly focusFallback?: () => void;
  /** A class for the message's box, to override its recipe. */
  readonly className?: string;
  /** The box's `data-testid`. */
  readonly "data-testid"?: string;
}

/**
 * A toast or banner: an icon, text and a dismiss button, so the variant is
 * never conveyed by colour alone. It is the one visible live region besides
 * the hidden announcer: `role="status"` for info and success, `role="alert"`
 * for errors.
 * @remarks The message is drawn by a private element
 *   (`StatusMessageElement`), which holds the live region, the countdown and
 *   the focus hand-back (its documentation says how they behave); this part
 *   takes the Dismiss name and the stop focus falls back to as properties (the
 *   mount gives each map's own region) and hands the element what it shows
 *   and a callback for each thing a person can do. It reads no context and
 *   draws nothing until the private elements have arrived.
 */
export function StatusMessage({
  variant,
  children,
  onDismiss,
  action,
  autoDismissMs,
  dismissLabel,
  focusFallback,
  className,
  "data-testid": testId,
}: StatusMessageProps) {
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<StatusMessageElement>
      tag={elements.value.status}
      className={elementHost}
      configure={(message) => {
        message.variant = variant;
        message.text = children;
        message.actionLabel = action?.label;
        message.dismissLabel = dismissLabel;
        message.testId = testId;
        message.boxClass = className;
        if (autoDismissMs !== undefined) {
          message.autoDismissMs = autoDismissMs;
        }
        message.onDismiss = onDismiss;
        message.onAction = action?.onClick;
        message.focusFallback = focusFallback;
      }}
    />
  );
}
