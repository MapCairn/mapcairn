// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ElementType, HTMLAttributes } from "react";
import { visuallyHidden } from "./VisuallyHidden.css";

/** Props for {@link VisuallyHidden}. */
export interface VisuallyHiddenProps extends HTMLAttributes<HTMLElement> {
  /** The element to render. Defaults to `span`. */
  readonly as?: ElementType;
}

/**
 * The reference host's one way to provide screen-reader-only text on its own
 * pages, such as a hidden heading or the words "(opens in a new tab)".
 */
export function VisuallyHidden({
  as: Component = "span",
  className,
  ...rest
}: VisuallyHiddenProps) {
  return (
    <Component
      {...rest}
      className={className ? `${visuallyHidden} ${className}` : visuallyHidden}
    />
  );
}
