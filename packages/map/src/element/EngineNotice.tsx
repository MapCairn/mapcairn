// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { EngineNoticeKind } from "../controller/types";
import { StatusMessage, type StatusMessageProps } from "../ui";
import type { ResolvedEngineNotice } from "./hostText";

/** Props for {@link EngineNotice}. */
export interface EngineNoticeProps
  extends Pick<StatusMessageProps, "dismissLabel" | "focusFallback"> {
  readonly notice: ResolvedEngineNotice;
  readonly kind: EngineNoticeKind;
  readonly onDismiss: () => void;
  /** The page's button was pressed. */
  readonly onAction: () => void;
}

/**
 * The page's notice for a map that could not start or stopped working, in its
 * words. A button is there only when the page named one, and pressing it only
 * says so: what it does, such as reloading the page that holds the map, is the
 * page's to decide. A `StatusMessage` is a live region, so the notice is
 * spoken once.
 */
export function EngineNotice({
  notice,
  kind,
  onDismiss,
  onAction,
  dismissLabel,
  focusFallback,
}: EngineNoticeProps) {
  return (
    <StatusMessage
      variant="error"
      dismissLabel={dismissLabel}
      focusFallback={focusFallback}
      data-testid="engine-error"
      action={
        notice.action ? { label: notice.action, onClick: onAction } : undefined
      }
      onDismiss={onDismiss}
    >
      {notice[kind]}
    </StatusMessage>
  );
}
