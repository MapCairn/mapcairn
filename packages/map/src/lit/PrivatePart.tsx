// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import { type Ref, useImperativeHandle, useLayoutEffect, useRef } from "react";
import type { PrivateElement } from "./PrivateElement";

/** Props for {@link PrivatePart}. */
export interface PrivatePartProps<Element extends PrivateElement> {
  /** The name the private element was defined under. */
  readonly tag: string;
  /** Applied to the element, which is the control's own outer box. */
  readonly className?: string;
  /** Hands the element what it draws. Runs on every commit. */
  readonly configure: (element: Element) => void;
  /**
   * Receives the element once it has drawn, for a parent that must reach
   * something inside it, such as a heading to focus. Set after `flush`, and
   * before the parent's own layout effects run.
   */
  readonly elementRef?: Ref<Element>;
}

/**
 * The React side of a private element: draws it, hands it its properties as
 * React commits and has it render at once (`PrivateElement.flush`), so a
 * parent's effect finds what the element draws, as it would with markup of
 * React's own. The element is a leaf: React renders nothing inside it.
 */
export function PrivatePart<Element extends PrivateElement>({
  tag,
  className,
  configure,
  elementRef,
}: PrivatePartProps<Element>) {
  const ref = useRef<Element>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    configure(element);
    element.flush();
  });
  useImperativeHandle(elementRef, () => ref.current as Element);
  // The tag is a name chosen when the element was defined, so it is a variable.
  const Host = tag as "div";
  return <Host ref={ref as React.Ref<HTMLDivElement>} className={className} />;
}
