// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { EngineNoticeKind } from "../controller/types";
import type { StatusMessageProps } from "../ui";
import type { ResolvedEngineNotice } from "./hostText";

/** What {@link engineNoticeProps} words and wires. */
export interface EngineNoticeInputs
  extends Pick<StatusMessageProps, "dismissLabel" | "focusFallback"> {
  readonly notice: ResolvedEngineNotice;
  readonly kind: EngineNoticeKind;
  readonly onDismiss: () => void;
  /** The page's button was pressed. */
  readonly onAction: () => void;
}

/**
 * The page's notice for a map that could not start or stopped working, in its
 * words, as a `StatusMessage`. A button is there only when the page named one,
 * and pressing it only says so: what it does, such as reloading the page that
 * holds the map, is the page's to decide. A `StatusMessage` is a live region,
 * so the notice is spoken once.
 */
export function engineNoticeProps({
  notice,
  kind,
  onDismiss,
  onAction,
  dismissLabel,
  focusFallback,
}: EngineNoticeInputs): StatusMessageProps {
  return {
    variant: "error",
    dismissLabel,
    focusFallback,
    "data-testid": "engine-error",
    action: notice.action
      ? { label: notice.action, onClick: onAction }
      : undefined,
    onDismiss,
    children: notice[kind],
  };
}
