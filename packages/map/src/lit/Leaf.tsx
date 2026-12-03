// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Ref } from "react";
import type { LeafPart } from "./leafPart";
import type { PrivateElement } from "./PrivateElement";
import { PrivatePart } from "./PrivatePart";
import { useLoadedPrivateElements } from "./usePrivateElements";

/** Props for {@link Leaf}. */
export interface LeafProps<Element extends PrivateElement, Props> {
  /** The part to draw. */
  readonly part: LeafPart<Element, Props>;
  /** What the part's `configure` sets the element from, on every commit. */
  readonly props: Props;
  /** Receives the element once it has drawn (see `PrivatePart`). */
  readonly elementRef?: Ref<Element>;
}

/**
 * The React side of a {@link LeafPart}: draws nothing until the private
 * elements have loaded, then the part's element, set from `props` as React
 * commits.
 */
export function Leaf<Element extends PrivateElement, Props>({
  part,
  props,
  elementRef,
}: LeafProps<Element, Props>) {
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<Element>
      tag={elements.value[part.element]}
      className={part.className}
      elementRef={elementRef}
      configure={(element) => part.configure(element, props)}
    />
  );
}
