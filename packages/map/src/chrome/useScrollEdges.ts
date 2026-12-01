// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type RefObject, useEffect, useLayoutEffect } from "react";
import { refreshScrollEdges, watchScrollEdges } from "./scrollEdges";

/**
 * Keeps `data-scroll-more` on a scroll container up to date (see
 * `refreshScrollEdges`), so its style can fade the edge that has more behind it
 * (`scrollFade`) and a test can read it.
 *
 * @param ref - The scroll container.
 * @remarks It is read again after every render of the caller (the content
 *   changes with them), when the container or one of its children resizes, and
 *   on scroll. Where there is no `ResizeObserver`, the render and the scroll
 *   still keep it current.
 */
export function useScrollEdges(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (ref.current) {
      refreshScrollEdges(ref.current);
    }
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    return watchScrollEdges(element);
  }, [ref]);
}
