// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { StatusMessageProps } from "../../ui/StatusMessage";

/** How long a locate request may wait before the interface says it is waiting. */
export const LOCATE_FEEDBACK_MS = 400;

/**
 * The longest delay a browser timer takes. A request has no limit the
 * interface knows: it is the provider's, and a permission prompt can wait for
 * as long as the person does. The line must never run out and cancel it.
 */
const NEVER_RUNS_OUT_MS = 2_147_483_647;

/** What {@link locateStatusProps} words and wires. */
export interface LocateStatusInputs
  extends Pick<StatusMessageProps, "dismissLabel" | "focusFallback"> {
  /** What the line says ("Finding your location..."), in the language shown. */
  readonly message: string;
  /** Cancels the request. Called from the line's dismiss button. */
  readonly onCancel: () => void;
}

/**
 * The line in the bottom-centre slot while a locate request has waited a
 * moment: a `StatusMessage`, which says itself once, politely, as it appears,
 * and whose Dismiss button cancels the request.
 */
export function locateStatusProps({
  message,
  onCancel,
  dismissLabel,
  focusFallback,
}: LocateStatusInputs): StatusMessageProps {
  return {
    variant: "info",
    dismissLabel,
    focusFallback,
    "data-testid": "locate-status",
    autoDismissMs: NEVER_RUNS_OUT_MS,
    onDismiss: onCancel,
    children: message,
  };
}
