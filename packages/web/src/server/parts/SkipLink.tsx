/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageKey } from "@mapcairn/core";
import type { Child } from "hono/jsx";
import { MESSAGE_ATTRIBUTE, SKIP_LINK_ATTRIBUTE } from "../../host/pageMarkup";
import { skipLink } from "../../parts/SkipLink/SkipLink.css";
import { visuallyHidden } from "../../parts/VisuallyHidden/VisuallyHidden.css";

/** Props for {@link SkipLink}. */
export interface SkipLinkProps {
  /** The id of the element to move focus to. It must be focusable. */
  readonly targetId: string;
  /** The link text, which the page words in English. */
  readonly children: Child;
  /** The catalogue message the text is, when the page follows the visitor's language. */
  readonly messageKey?: MessageKey;
  /** Another class for the link. */
  readonly class?: string;
}

/**
 * The first focusable element on a host page. It is visually hidden until it
 * receives focus, then shows with the focus ring. In the browser,
 * `installSkipLinks` moves focus to the target when it is activated, and the
 * link still works as an ordinary anchor without a script.
 */
export function SkipLink({
  targetId,
  children,
  messageKey,
  class: extra,
}: SkipLinkProps) {
  const classes = [visuallyHidden, skipLink, extra].filter(Boolean).join(" ");
  return (
    <a
      href={`#${targetId}`}
      class={classes}
      {...{ [SKIP_LINK_ATTRIBUTE]: "" }}
      {...(messageKey === undefined ? {} : { [MESSAGE_ATTRIBUTE]: messageKey })}
    >
      {children}
    </a>
  );
}
