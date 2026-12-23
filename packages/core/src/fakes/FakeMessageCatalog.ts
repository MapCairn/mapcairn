// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMessageCatalog } from "../messages/createMessageCatalog";
import { EN_US_CATALOG } from "../messages/en-US";
import type {
  MessageCatalog,
  MessageKey,
  MessageListType,
  MessageParams,
} from "../ports/messages";

/**
 * One recorded call to {@link FakeMessageCatalog.t} or `.plural`.
 *
 * @beta
 */
export interface MessageCatalogCall {
  /** The key that was asked for. */
  readonly key: MessageKey;
  /** The parameters that were passed with it. */
  readonly params: unknown;
}

/** Options for {@link FakeMessageCatalog}. */
export interface FakeMessageCatalogOptions {
  /** Defaults to "en-US". */
  readonly language?: string;
  /** An `Intl` numbering system for numbers and days, such as "latn". */
  readonly numberingSystem?: string;
  /**
   * The language's reading direction, as `createMessageCatalog`'s
   * `direction` option: it decides whether text parameters are isolated.
   */
  readonly direction?: "ltr" | "rtl";
  /** Forces parameter isolation on or off, as `createMessageCatalog`'s option does. */
  readonly isolateParameters?: boolean;
  /** Host-defined layer template, unit and label translations. */
  readonly layerTemplates?: Readonly<Record<string, string>>;
  /** Host-defined definition text translations, by `HostText` key. */
  readonly definitionTexts?: Readonly<Record<string, string>>;
  /**
   * Replaces specific keys' catalog values. Scripting a value whose
   * placeholders do not match the key's real `MessageParams` entry (a
   * placeholder mismatch) is how a test exercises a translation that has
   * drifted: the mismatched placeholder is left in the returned text.
   * Overrides may use category-keyed, two-form or plain values.
   */
  readonly overrides?: Partial<Record<MessageKey, string>>;
  /**
   * Keys to treat as missing from the active catalog, so `t`/`plural` fall
   * back to the English value and warn, as a real catalog would for a
   * translation that has not caught up with a new key.
   */
  readonly missingKeys?: readonly MessageKey[];
}

/**
 * A scripted {@link MessageCatalog}.
 *
 * How to script it: pass `overrides` to change what a key resolves to, or
 * `missingKeys` to simulate a translation that lacks a key (falls back to
 * English and warns, like the real catalog). `calls` records every `t`/
 * `plural` call in order, so a component test can assert on the key and
 * parameters a component asked for, rather than only on rendered text.
 * `list` is not scripted: it formats with `Intl.ListFormat`, the same as the
 * real catalog, because it needs no catalog lookup to fake.
 */
export class FakeMessageCatalog implements MessageCatalog {
  /**
   * Every `t` and `plural` call, in order, with its key and parameters.
   *
   * @beta
   */
  readonly calls: MessageCatalogCall[] = [];

  /** The host's layer template translations the fake was given, if any. */
  readonly layerTemplates?: Readonly<Record<string, string>>;

  /** The host's definition text translations the fake was given, if any. */
  readonly definitionTexts?: Readonly<Record<string, string>>;

  readonly #inner: MessageCatalog;

  constructor(options: FakeMessageCatalogOptions = {}) {
    this.layerTemplates = options.layerTemplates;
    this.definitionTexts = options.definitionTexts;
    const language = options.language ?? "en-US";
    const active: Partial<Record<MessageKey, string>> = {
      ...EN_US_CATALOG,
      ...options.overrides,
    };
    for (const key of options.missingKeys ?? []) {
      delete active[key];
    }
    this.#inner = createMessageCatalog(
      language,
      active as Record<MessageKey, string>,
      {
        ...(options.numberingSystem === undefined
          ? {}
          : { numberingSystem: options.numberingSystem }),
        ...(options.direction === undefined
          ? {}
          : { direction: options.direction }),
        ...(options.isolateParameters === undefined
          ? {}
          : { isolateParameters: options.isolateParameters }),
      },
    );
  }

  /** The `Intl` numbering system the fake was given, or `undefined`. */
  get numberingSystem(): string | undefined {
    return this.#inner.numberingSystem;
  }

  /** The language tag, `en-US` unless the options say otherwise. */
  get language(): string {
    return this.#inner.language;
  }

  // Arrow properties, not methods: a component that destructures `const {
  // t } = useMessages()` (as it would with the real catalog's object
  // literal) keeps a callable function with no `this` to lose.
  /** Records the call, then returns the catalog text for the key with its parameters filled in. */
  t = <K extends MessageKey>(key: K, params: MessageParams[K]): string => {
    this.calls.push({ key, params });
    return this.#inner.t(key, params);
  };

  /** Records the call, then returns the form of the text that the count selects. */
  plural = <K extends MessageKey>(
    key: K,
    params: MessageParams[K] & { readonly count: number },
  ): string => {
    this.calls.push({ key, params });
    return this.#inner.plural(key, params);
  };

  /** Joins the items with `Intl.ListFormat`. It is not recorded or scripted. */
  list = (items: readonly string[], type?: MessageListType): string => {
    return this.#inner.list(items, type);
  };
}
