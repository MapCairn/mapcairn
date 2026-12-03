// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Ref } from "react";
import type { LeafElements, LeafKey, LeafPart } from "./leafPart";
import { PrivatePart } from "./PrivatePart";
import { useLoadedPrivateElements } from "./usePrivateElements";

/** Props for {@link Leaf}. */
export interface LeafProps<Key extends LeafKey, Props> {
  /** The part to draw. */
  readonly part: LeafPart<Key, Props>;
  /** What the part's `configure` sets the element from, on every commit. */
  readonly props: Props;
  /** Receives the element once it has drawn (see `PrivatePart`). */
  readonly elementRef?: Ref<LeafElements[Key]>;
}

/**
 * The React side of a {@link LeafPart}: draws nothing until the private
 * elements have loaded, then the part's element, set from `props` as React
 * commits.
 */
export function Leaf<Key extends LeafKey, Props>({
  part,
  props,
  elementRef,
}: LeafProps<Key, Props>) {
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<LeafElements[Key]>
      tag={elements.value[part.element]}
      className={part.className}
      elementRef={elementRef}
      configure={(element) => part.configure(element, props)}
    />
  );
}
