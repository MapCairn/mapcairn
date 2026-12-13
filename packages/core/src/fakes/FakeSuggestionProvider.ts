// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { SearchError, type SearchErrorKind } from "../ports/errors";
import type { SearchResult } from "../ports/search";
import type { SuggestionProvider, SuggestOptions } from "../ports/suggestions";
import {
  abortable,
  createDeferred,
  type Deferred,
  type HeldCall,
} from "./internal";

/**
 * A recorded call to {@link FakeSuggestionProvider.suggest}.
 *
 * @beta
 */
export interface RecordedSuggestCall {
  /** The query as it was passed, before trimming. */
  readonly query: string;
  /** The options that were passed, if any. */
  readonly options: SuggestOptions | undefined;
}

/**
 * Handle for a request held with {@link FakeSuggestionProvider.holdNext}.
 *
 * @beta
 */
export type HeldSuggestCall = HeldCall<readonly SearchResult[]>;

/**
 * A scripted {@link SuggestionProvider} with no network and no timers.
 *
 * How to script it:
 * - `setResults(query, results)` answers one query; `setDefaultResults`
 *   answers every other query (empty by default). Queries are matched after
 *   trimming.
 * - `failWith(kind)` makes every call reject with a `SearchError` until
 *   `clearFailure()`.
 * - `holdNext()` keeps the next call pending until the returned handle
 *   resolves or rejects it. Holds queue in order.
 * - A blank query resolves to an empty array without using any script.
 * - Every call honours its `AbortSignal` by rejecting with `PortAbortError`.
 * - `suggestCalls` records what the ui asked.
 */
export class FakeSuggestionProvider implements SuggestionProvider {
  /**
   * Every `suggest` call, in order, with its query and options.
   *
   * @beta
   */
  readonly suggestCalls: RecordedSuggestCall[] = [];

  readonly #byQuery = new Map<string, readonly SearchResult[]>();
  #defaultResults: readonly SearchResult[] = [];
  #failure: SearchErrorKind | null = null;
  readonly #holds: Deferred<readonly SearchResult[]>[] = [];

  /**
   * Answers suggestions for `query` (trimmed) with `results`.
   *
   * @beta
   */
  setResults(query: string, results: readonly SearchResult[]): void {
    this.#byQuery.set(query.trim(), results);
  }

  /**
   * Answers every query that has no specific script.
   *
   * @beta
   */
  setDefaultResults(results: readonly SearchResult[]): void {
    this.#defaultResults = results;
  }

  /**
   * Makes every later call reject with a `SearchError` of this kind.
   *
   * @beta
   */
  failWith(kind: SearchErrorKind): void {
    this.#failure = kind;
  }

  /**
   * Stops {@link FakeSuggestionProvider.failWith} failing calls.
   *
   * @beta
   */
  clearFailure(): void {
    this.#failure = null;
  }

  /**
   * Holds the next call until the handle settles it.
   *
   * @beta
   */
  holdNext(): HeldSuggestCall {
    const deferred = createDeferred<readonly SearchResult[]>();
    this.#holds.push(deferred);
    return deferred;
  }

  /** Answers with the results scripted for the trimmed query, or the default results. A blank query resolves to an empty list without using any script. */
  suggest(
    query: string,
    options?: SuggestOptions,
  ): Promise<readonly SearchResult[]> {
    this.suggestCalls.push({ query, options });
    return abortable(() => {
      const key = query.trim();
      if (key === "") {
        return Promise.resolve([]);
      }
      const hold = this.#holds.shift();
      if (hold !== undefined) {
        return hold.promise;
      }
      if (this.#failure !== null) {
        return Promise.reject(new SearchError(this.#failure));
      }
      return Promise.resolve(this.#byQuery.get(key) ?? this.#defaultResults);
    }, options?.signal);
  }
}
