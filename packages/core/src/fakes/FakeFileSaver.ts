// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  FileSaveFailureKind,
  FileSaveResult,
  FileSaver,
  SavedFile,
} from "../ports/files";

/**
 * A recording {@link FileSaver}.
 *
 * How to script it: it succeeds by default. `failWith(reason)` makes every
 * later save resolve to `{ ok: false, kind }` and `succeed()` restores
 * success. `saved` holds the files that were saved and `attempts` every file
 * offered. It never rejects.
 */
export class FakeFileSaver implements FileSaver {
  /**
   * The files that were saved, in order.
   *
   * @beta
   */
  readonly saved: SavedFile[] = [];
  /**
   * Every file offered, in order, whether it was saved or not.
   *
   * @beta
   */
  readonly attempts: SavedFile[] = [];

  #failure: FileSaveFailureKind | null = null;

  /**
   * Makes every later save fail for this reason.
   *
   * @beta
   */
  failWith(reason: FileSaveFailureKind): void {
    this.#failure = reason;
  }

  /**
   * Makes every later save succeed.
   *
   * @beta
   */
  succeed(): void {
    this.#failure = null;
  }

  /** Records the file in `attempts`, and in `saved` too unless a failure is scripted. It resolves to a result and never rejects. */
  save(file: SavedFile): Promise<FileSaveResult> {
    this.attempts.push(file);
    if (this.#failure !== null) {
      return Promise.resolve({ ok: false, kind: this.#failure });
    }
    this.saved.push(file);
    return Promise.resolve({ ok: true });
  }
}
