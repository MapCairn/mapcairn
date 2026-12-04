/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageKey } from "@mapcairn/core";
import type { Child } from "hono/jsx";
import { MESSAGE_ATTRIBUTE } from "../../host/pageMarkup";
import { visuallyHidden } from "../../parts/VisuallyHidden/VisuallyHidden.css";

/** The elements a page hides text in. */
type HiddenTag = "span" | "h1" | "p";

/** Props for {@link VisuallyHidden}. */
export interface VisuallyHiddenProps {
  /** The element to write. Defaults to `span`. */
  readonly as?: HiddenTag;
  /** The catalogue message the text is, when the page follows the visitor's language. */
  readonly messageKey?: MessageKey;
  readonly children?: Child;
}

/**
 * Screen-reader-only text on the reference host's own pages, such as a hidden
 * heading or a description for readers that do not run the page's script.
 */
export function VisuallyHidden({
  as: Tag = "span",
  messageKey,
  children,
}: VisuallyHiddenProps) {
  return (
    <Tag
      class={visuallyHidden}
      {...(messageKey === undefined ? {} : { [MESSAGE_ATTRIBUTE]: messageKey })}
    >
      {children}
    </Tag>
  );
}
