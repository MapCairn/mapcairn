// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafElements, LeafKey, LeafPart } from "./leafPart";
import type { PrivateElement } from "./PrivateElement";
import type { PrivateElementTags } from "./privateElements";

/** A leaf part's element, made and kept by plain code. */
export interface MountedLeaf<Key extends LeafKey, Props> {
  /** The part's element. Put it in the page where it belongs. */
  readonly element: LeafElements[Key] & PrivateElement;
  /** Sets the element from new props and has it render at once. */
  readonly update: (props: Props) => void;
  /** Takes the element out of the page. */
  readonly destroy: () => void;
}

/**
 * Makes a {@link LeafPart}'s element, with no framework: the tag it was
 * defined under, the part's class, set from `props` and rendered at once
 * (`PrivateElement.flush`). `Leaf` does the same as React commits.
 *
 * @param tags The names the private elements were defined under, once loaded.
 * @param part The part to draw.
 * @param props What the part's `configure` sets the element from.
 */
export function mountLeaf<Key extends LeafKey, Props>(
  tags: PrivateElementTags,
  part: LeafPart<Key, Props>,
  props: Props,
): MountedLeaf<Key, Props> {
  const element = document.createElement(
    tags[part.element],
  ) as LeafElements[Key] & PrivateElement;
  if (part.className) {
    element.className = part.className;
  }
  const update = (next: Props) => {
    part.configure(element, next);
    element.flush();
  };
  update(props);
  return { element, update, destroy: () => element.remove() };
}
