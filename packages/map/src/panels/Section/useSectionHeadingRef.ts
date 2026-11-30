// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type Ref, type RefObject, useImperativeHandle } from "react";

/**
 * Hands the sheet the heading of a section drawn by a private element, so it
 * can focus it. The heading is inside the element, drawn by the time this
 * effect runs, so it is read from the element when the elements arrive or the
 * level changes, which draws a new tag, and not on every render. The ref gets
 * `null` while the element is not there.
 *
 * @param headingRef The sheet's ref, if it passed one.
 * @param element The ref the section's `PrivatePart` fills with its element.
 * @param status Where the private elements stand (`useLoadedPrivateElements`).
 * @param headingLevel The section's heading level.
 */
export function useSectionHeadingRef(
  headingRef: Ref<HTMLHeadingElement> | undefined,
  element: RefObject<{ heading: HTMLHeadingElement | null } | null>,
  status: string,
  headingLevel: number,
): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the elements arriving and the level are the triggers; the heading is read from the element as it is then.
  useImperativeHandle(
    headingRef,
    () => element.current?.heading ?? (null as unknown as HTMLHeadingElement),
    [status, headingLevel],
  );
}
