// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type GeometryError, validateGeometry } from "../geometry";
import { FeatureQueryError, type FeatureQueryErrorKind } from "../ports/errors";
import type {
  FeatureQuery,
  FeatureQueryRequest,
  SelectionHit,
} from "../ports/featureQuery";
import { featureRefKey } from "../ports/selection";
import { abortable } from "./internal";

/**
 * The failures {@link FakeFeatureQuery.failWith} can script. Beta with
 * {@link FeatureQuery}.
 *
 * @beta
 */
export type FakeFeatureQueryFailure = Exclude<FeatureQueryErrorKind, "aborted">;

/** Rejects a request the port rules call invalid. */
function checkRequest({ area, limit }: FeatureQueryRequest): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new FeatureQueryError(
      "invalid",
      "A query needs a limit that is a whole number of at least 1.",
    );
  }
  try {
    validateGeometry(area);
  } catch (error) {
    // `validateGeometry` throws only a `GeometryError`.
    throw new FeatureQueryError("invalid", (error as GeometryError).message);
  }
  if (area.type !== "Polygon" || area.coordinates.length === 0) {
    throw new FeatureQueryError(
      "invalid",
      "A query needs a polygon with a ring.",
    );
  }
}

/** The first `limit` hits in the named layers, each feature once. */
function selectHits(
  hits: readonly SelectionHit[],
  layerIds: readonly string[],
  limit: number,
): SelectionHit[] {
  const named = new Set(layerIds);
  const seen = new Set<string>();
  const selected: SelectionHit[] = [];
  for (const hit of hits) {
    const key = featureRefKey({
      layerId: hit.layerId,
      featureId: hit.feature.id,
    });
    if (!named.has(hit.layerId) || seen.has(key)) {
      continue;
    }
    seen.add(key);
    selected.push(hit);
    if (selected.length === limit) {
      break;
    }
  }
  return selected;
}

function abortedError(): FeatureQueryError {
  return new FeatureQueryError("aborted", "The query was cancelled.");
}

/**
 * A scripted {@link FeatureQuery} with no network and no timers.
 *
 * How to script it:
 * - `respondWith(hits)` says what lies inside whatever area is asked about.
 *   It answers every later query with the first `limit` of those hits in the
 *   layers asked about, each feature once, as the port rules require. With no
 *   script it finds nothing.
 * - `failWith(kind)` makes every query reject with a `FeatureQueryError` until
 *   `clearFailure()`.
 * - `hold()` keeps every later query pending until the function it returns is
 *   called, which also lets the queries held since then answer. Releasing an
 *   earlier hold does not free queries made under a later one.
 * - A request is checked first: a `limit` that is not a whole number of at
 *   least 1, or an `area` that is not a polygon with at least one closed ring
 *   on the globe, rejects as `invalid`. The check comes before any hold or failure, so a bad request
 *   never uses a script.
 * - Every query honours its `AbortSignal` by rejecting with a
 *   `FeatureQueryError` of kind `aborted`, before the call or while it is
 *   held.
 * - `calls` records what the ui asked.
 *
 * Beta with {@link FeatureQuery}.
 *
 * @beta
 */
export class FakeFeatureQuery implements FeatureQuery {
  /** Every request the ui made, in order, including ones that were refused or failed. */
  readonly calls: FeatureQueryRequest[] = [];

  #hits: readonly SelectionHit[] = [];
  #failure: FakeFeatureQueryFailure | null = null;
  #held: Promise<void> | null = null;

  /** Answers every later query from these hits. */
  respondWith(hits: readonly SelectionHit[]): void {
    this.#hits = hits;
  }

  /** Makes every later query reject with a `FeatureQueryError` of this kind. */
  failWith(kind: FakeFeatureQueryFailure): void {
    this.#failure = kind;
  }

  /** Stops {@link FakeFeatureQuery.failWith} failing queries. */
  clearFailure(): void {
    this.#failure = null;
  }

  /**
   * Holds every later query until the returned function is called. A later
   * `hold` replaces this one for queries made after it, and releasing this one
   * then leaves that hold in place.
   */
  hold(): () => void {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.#held = held;
    return () => {
      if (this.#held === held) {
        this.#held = null;
      }
      release();
    };
  }

  /** Checks the request, then answers as scripted: the first `limit` of the scripted hits in the layers asked about, a held, failed or aborted query, or no hits when nothing is scripted. */
  within(request: FeatureQueryRequest): Promise<readonly SelectionHit[]> {
    this.calls.push(request);
    return abortable(
      async () => {
        checkRequest(request);
        await this.#held;
        if (this.#failure !== null) {
          throw new FeatureQueryError(this.#failure);
        }
        return selectHits(this.#hits, request.layerIds, request.limit);
      },
      request.signal,
      abortedError,
    );
  }
}
