// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { detailUrl, feedUrls } from "../layers/feed";
import { identifyRequestUrl } from "../layers/identify";
import { LayerError, type RequestFailureKind } from "../ports/errors";
import type {
  LayerDetailRequest,
  LayerFeature,
  LayerIdentifyRequest,
  LayerLoadRequest,
  LayerLoadResult,
  LayerSource,
} from "../ports/layers";

type Outcome =
  | { readonly kind: "features"; readonly features: readonly LayerFeature[] }
  | { readonly kind: "failure"; readonly error: RequestFailureKind };

/**
 * A request the fake received, with the URL a real source would fetch.
 *
 * @beta
 */
export type RecordedLayerRequest<T> = T & { readonly url: string };

/**
 * An in-memory {@link LayerSource}.
 *
 * How to script it, per layer id: `setFeatures` for what `load` returns
 * (none means an `empty` error), `fail` to reject with a request failure
 * kind, `setDetail` for what `loadDetail` returns, and `hold` to make
 * every load wait until the returned function is called. The last call for a
 * layer wins. `requests` and `detailRequests` record what was asked, with the
 * URL the real source would have requested, worked out by the core URL
 * helpers. A detail URL off the definition's declared origins is refused
 * with `invalid`, as the real source does. Aborts are honoured before and
 * after a hold.
 *
 * `identify` is scripted apart from `load`, also per layer id, so a layer
 * can be both loaded and identified without one affecting the other:
 * `setIdentified` for what it finds (a layer it was not told about finds
 * nothing and resolves to an empty list, never `empty`), `failIdentify` to
 * reject with a request failure kind, and `holdIdentify(layerId)` to make
 * that one layer's identifies wait until the returned function is called.
 * `hold` does not hold an identify, and `holdIdentify` does not hold a load.
 * `identifyRequests` records what was asked, with the URL the real source
 * would have requested. A tap that cannot be turned into an `https` URL is
 * refused with `invalid` and not recorded, as a real source refuses it.
 *
 * `setOversizeAnswer` makes the provider's answer to a load or to a detail
 * load larger than the source's limit, so the fake refuses it with `invalid`
 * as a real source does; the other kind of answer is not affected, so
 * features can load while their detail is refused. The fake applies no limit
 * to an identify answer. A second `holdIdentify` for
 * a layer replaces the first, and releasing the first leaves the second in
 * place.
 */
export class FakeLayerSource implements LayerSource {
  /**
   * Every `load` request, in order, with the URL a real source would have fetched.
   *
   * @beta
   */
  readonly requests: RecordedLayerRequest<LayerLoadRequest>[] = [];
  /**
   * Every `loadDetail` request, in order, with the URL a real source would have fetched.
   *
   * @beta
   */
  readonly detailRequests: RecordedLayerRequest<LayerDetailRequest>[] = [];
  /**
   * Every `identify` request that was accepted, in order, with the URL a real source would have fetched.
   *
   * @beta
   */
  readonly identifyRequests: RecordedLayerRequest<LayerIdentifyRequest>[] = [];

  readonly #outcomes = new Map<string, Outcome>();
  readonly #identified = new Map<string, Outcome>();
  readonly #details = new Map<string, readonly LayerFeature[]>();
  readonly #oversize = new Set<string>();
  readonly #heldIdentifies = new Map<string, Promise<void>>();
  #held: Promise<void> | null = null;

  /** Makes `load` for a layer return these features. */
  setFeatures(layerId: string, features: readonly LayerFeature[]): void {
    this.#outcomes.set(layerId, { kind: "features", features });
  }

  /**
   * Makes `load` for a layer reject with a `LayerError` of this kind.
   *
   * @beta
   */
  fail(layerId: string, error: RequestFailureKind): void {
    this.#outcomes.set(layerId, { kind: "failure", error });
  }

  /**
   * Makes `identify` for a layer find these features.
   *
   * @beta
   */
  setIdentified(layerId: string, features: readonly LayerFeature[]): void {
    this.#identified.set(layerId, { kind: "features", features });
  }

  /**
   * Makes `identify` for a layer reject with a `LayerError` of this kind.
   *
   * @beta
   */
  failIdentify(layerId: string, error: RequestFailureKind): void {
    this.#identified.set(layerId, { kind: "failure", error });
  }

  /**
   * Makes the answer `load` (`"feed"`) or `loadDetail` (`"detail"`)
   * reads for a layer larger than the source's limit, so it rejects with
   * `invalid`.
   *
   * @beta
   */
  setOversizeAnswer(layerId: string, kind: "feed" | "detail"): void {
    this.#oversize.add(`${kind}:${layerId}`);
  }

  /**
   * Makes `loadDetail` for a layer return these shapes.
   *
   * @beta
   */
  setDetail(layerId: string, shapes: readonly LayerFeature[]): void {
    this.#details.set(layerId, shapes);
  }

  /**
   * Makes every load wait until the returned function is called.
   *
   * @beta
   */
  hold(): () => void {
    let release!: () => void;
    this.#held = new Promise<void>((resolve) => {
      release = resolve;
    });
    return () => {
      this.#held = null;
      release();
    };
  }

  /**
   * Makes every identify of one layer wait until the returned function is
   * called. Other layers' identifies, and every load, are not held.
   *
   * @beta
   */
  holdIdentify(layerId: string): () => void {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.#heldIdentifies.set(layerId, held);
    return () => {
      if (this.#heldIdentifies.get(layerId) === held) {
        this.#heldIdentifies.delete(layerId);
      }
      release();
    };
  }

  /** Answers from `setFeatures`, or rejects as `fail` or `hold` scripts. A layer with no features scripted rejects as `empty`. */
  async load(request: LayerLoadRequest): Promise<LayerLoadResult> {
    const { definition, controls, now, signal, area } = request;
    for (const url of feedUrls(definition, controls, now, area)) {
      this.requests.push({ ...request, url });
    }
    await this.#wait(signal, this.#held);
    this.#refuseOversize("feed", definition.id);
    const outcome = this.#outcomes.get(definition.id);
    if (outcome?.kind === "failure") {
      throw new LayerError(outcome.error);
    }
    if (!outcome || outcome.features.length === 0) {
      throw new LayerError("empty");
    }
    return { features: outcome.features };
  }

  /** Answers from `setDetail`. A detail URL outside the definition's declared origins is refused as `invalid`. */
  async loadDetail(
    request: LayerDetailRequest,
  ): Promise<readonly LayerFeature[]> {
    const url = detailUrl(request.definition, request.feature);
    if (url === null) {
      throw new LayerError("invalid", "The detail URL is not allowed.");
    }
    this.detailRequests.push({ ...request, url });
    await this.#wait(request.signal, this.#held);
    this.#refuseOversize("detail", request.definition.id);
    const shapes = this.#details.get(request.definition.id) ?? [];
    if (shapes.length === 0) {
      throw new LayerError("empty");
    }
    return shapes;
  }

  /** Answers from `setIdentified`, resolving to an empty list for a layer that was not scripted. */
  async identify(
    request: LayerIdentifyRequest,
  ): Promise<readonly LayerFeature[]> {
    const { definition, controls, now, at, signal } = request;
    this.identifyRequests.push({
      ...request,
      url: identifyRequestUrl(definition, controls, now, at),
    });
    await this.#wait(signal, this.#heldIdentifies.get(definition.id) ?? null);
    const outcome = this.#identified.get(definition.id);
    if (outcome?.kind === "failure") {
      throw new LayerError(outcome.error);
    }
    return outcome?.features ?? [];
  }

  #refuseOversize(kind: "feed" | "detail", layerId: string): void {
    if (this.#oversize.has(`${kind}:${layerId}`)) {
      throw new LayerError("invalid", "The response is too large.");
    }
  }

  async #wait(
    signal: AbortSignal | undefined,
    held: Promise<void> | null,
  ): Promise<void> {
    if (signal?.aborted) {
      throw new LayerError("aborted");
    }
    if (held !== null) {
      await held;
    }
    if (signal?.aborted) {
      throw new LayerError("aborted");
    }
  }
}
