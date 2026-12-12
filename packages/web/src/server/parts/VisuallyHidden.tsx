/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Child } from "hono/jsx";
import { visuallyHidden } from "../../parts/VisuallyHidden/VisuallyHidden.css";

/** The elements a page hides text in. */
type HiddenTag = "span" | "h1" | "p";

/** Props for {@link VisuallyHidden}. */
export interface VisuallyHiddenProps {
  /** The element to write. Defaults to `span`. */
  readonly as?: HiddenTag;
  readonly children?: Child;
}

/**
 * Screen-reader-only text on the reference host's own pages, such as a hidden
 * heading or a description for readers that do not run the page's script.
 */
export function VisuallyHidden({
  as: Tag = "span",
  children,
}: VisuallyHiddenProps) {
  return <Tag class={visuallyHidden}>{children}</Tag>;
}
