// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./StatusMessage.css";
import type { StatusMessageProps } from "./statusMessageProps";

/** The status message as a part: the message element, set from {@link StatusMessageProps}. */
export const statusMessagePart: LeafPart<"status", StatusMessageProps> = {
  element: "status",
  className: elementHost,
  configure(message, props) {
    message.variant = props.variant;
    message.text = props.children;
    message.actionLabel = props.action?.label;
    message.dismissLabel = props.dismissLabel;
    message.testId = props["data-testid"];
    message.boxClass = props.className;
    if (props.autoDismissMs !== undefined) {
      message.autoDismissMs = props.autoDismissMs;
    }
    message.onDismiss = props.onDismiss;
    message.onAction = props.action?.onClick;
    message.focusFallback = props.focusFallback;
  },
};
