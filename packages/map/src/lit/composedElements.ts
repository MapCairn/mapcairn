// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { PrivateElement } from "./PrivateElement";

/**
 * The private elements one element draws inside its own template. A template
 * cannot bind a tag name, so the owner takes each by a key and draws the node:
 * it is the same node on every render, so it keeps its focus and its state.
 * One a render does not take is let go, and starts afresh when it comes back.
 *
 * A render calls {@link ComposedElements.begin}, takes what it draws, then
 * calls {@link ComposedElements.end}. The owner's `getUpdateComplete` awaits
 * {@link ComposedElements.settled}, so its `updateComplete` means all of it
 * has drawn.
 */
export class ComposedElements {
  readonly #made = new Map<string, PrivateElement>();
  readonly #taken = new Set<string>();

  /** Starts a render. */
  begin(): void {
    this.#taken.clear();
  }

  /**
   * The element for `key`, made by the name `tag` gives when it is first
   * needed, and noted as drawn.
   */
  take<Element extends PrivateElement>(
    key: string,
    tag: () => string,
  ): Element {
    let element = this.#made.get(key) as Element | undefined;
    if (element === undefined) {
      element = document.createElement(tag()) as unknown as Element;
      this.#made.set(key, element);
    }
    this.#taken.add(key);
    return element;
  }

  /** The element the last render drew for `key`, if it drew one. */
  get<Element extends PrivateElement>(key: string): Element | undefined {
    return this.#made.get(key) as Element | undefined;
  }

  /** Ends a render: lets go of every element it did not take. */
  end(): void {
    for (const key of this.#made.keys()) {
      if (!this.#taken.has(key)) {
        this.#made.delete(key);
      }
    }
  }

  /** Resolves when the drawn elements have drawn. One that never joined the page never completes, so it is not waited for. */
  async settled(): Promise<void> {
    await Promise.all(
      [...this.#made.values()]
        .filter((element) => element.isConnected)
        .map((element) => element.updateComplete),
    );
  }
}
