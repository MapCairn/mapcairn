// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { PrivateElement } from "./PrivateElement";
import type { PrivateElementTags } from "./privateElements";

/**
 * A part that is one private element and nothing else: which element it is,
 * the class on its box and how its properties are set from the part's props.
 * It is plain data and a function, with no React and no DOM of its own, so a
 * React component (`Leaf`) and an owner that is not React can both draw it:
 * make the element named `element` in `PrivateElementTags`, give it
 * `className`, call `configure`, then `flush` it.
 */
export interface LeafPart<Element extends PrivateElement, Props> {
  /** Which private element draws the part, as a key of the names it was defined under. */
  readonly element: keyof PrivateElementTags;
  /** Applied to the element, which is the part's own outer box. */
  readonly className?: string;
  /** Hands the element what it draws. Safe to call again with new props. */
  readonly configure: (element: Element, props: Props) => void;
}
