// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type Ref, useImperativeHandle, useLayoutEffect, useRef } from "react";
import type { LeafElements, LeafKey, LeafPart } from "./leafPart";
import type { PrivateElement } from "./PrivateElement";
import { useLoadedPrivateElements } from "./usePrivateElements";

/** Props for {@link Leaf}. */
export interface LeafProps<Key extends LeafKey, Props> {
  /** The part to draw. */
  readonly part: LeafPart<Key, Props>;
  /** What the part's `configure` sets the element from, on every commit. */
  readonly props: Props;
  /**
   * Receives the element once it has drawn, for a parent that must reach
   * something inside it, such as a heading to focus. Set after the element has
   * rendered, and before the parent's own layout effects run.
   */
  readonly elementRef?: Ref<LeafElements[Key]>;
}

/**
 * The React side of a {@link LeafPart}: draws nothing until the private
 * elements have loaded, then the part's element. As React commits it sets the
 * element from `props` and has it render at once (`PrivateElement.flush`), so
 * a parent's effect finds what the element draws, as it would with markup of
 * React's own. The element is a leaf: React renders nothing inside it.
 */
export function Leaf<Key extends LeafKey, Props>({
  part,
  props,
  elementRef,
}: LeafProps<Key, Props>) {
  const elements = useLoadedPrivateElements();
  const ref = useRef<LeafElements[Key] & PrivateElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    part.configure(element, props);
    element.flush();
  });
  useImperativeHandle(elementRef, () => ref.current as LeafElements[Key]);
  if (elements.status !== "ready") {
    return null;
  }
  // The tag is a name chosen when the element was defined, so it is a variable.
  const Host = elements.value[part.element] as "div";
  return <Host ref={ref as Ref<HTMLDivElement>} className={part.className} />;
}
