// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  ClipboardFailureKind,
  ClipboardResult,
  ClipboardWriter,
} from "../ports/clipboard";

/**
 * A recording {@link ClipboardWriter}.
 *
 * How to script it: it succeeds by default. `failWith(reason)` makes every
 * later copy resolve to `{ ok: false, kind }` and `succeed()` restores
 * success. `written` holds the text of copies that succeeded and `attempts`
 * the text of every call. It never rejects.
 */
export class FakeClipboard implements ClipboardWriter {
  /**
   * The text of every copy that succeeded, in order.
   *
   * @beta
   */
  readonly written: string[] = [];
  /**
   * The text of every call, whether it succeeded or not, in order.
   *
   * @beta
   */
  readonly attempts: string[] = [];

  #failure: ClipboardFailureKind | null = null;

  /**
   * Makes every later copy fail for this reason.
   *
   * @beta
   */
  failWith(reason: ClipboardFailureKind): void {
    this.#failure = reason;
  }

  /**
   * Makes every later copy succeed.
   *
   * @beta
   */
  succeed(): void {
    this.#failure = null;
  }

  /** Records the text in `attempts`, and in `written` too unless a failure is scripted. It resolves to a result and never rejects. */
  writeText(text: string): Promise<ClipboardResult> {
    this.attempts.push(text);
    if (this.#failure !== null) {
      return Promise.resolve({ ok: false, kind: this.#failure });
    }
    this.written.push(text);
    return Promise.resolve({ ok: true });
  }
}
