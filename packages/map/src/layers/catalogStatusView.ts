// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  describeLayersLoadFailed,
  describeLayersLoading,
  describeLayersRefreshFailed,
  describeLayersSkipped,
  describeNoLayers,
  formatMessage,
  type MessageCatalog,
} from "@mapcairn/core";
import type { RetryLook } from "./catalogRetry";
import type { CatalogView } from "./catalogView";

/** Every phrase the catalog status can say, looked up in the active catalog. */
export interface CatalogStatusWords {
  /** "Loading layers". */
  readonly loading: string;
  /** What failed: the load, or a refresh that left the last list showing. */
  readonly failure: string;
  /** "No layers are available." */
  readonly empty: string;
  /** How many definitions could not be shown, as a phrase with no full stop. */
  readonly skipped: string;
  /** The retry button's text. */
  readonly tryAgain: string;
}

/** What {@link catalogWords} reads. */
export interface CatalogWordsInput {
  /** Whether the catalog itself failed to load, rather than only a refresh of its list. */
  readonly failedLoad: boolean;
  /** How many definitions were left out. */
  readonly skipped: number;
  readonly messages: MessageCatalog;
}

/** Looks up what the catalog status may say. */
export function catalogWords({
  failedLoad,
  skipped,
  messages,
}: CatalogWordsInput): CatalogStatusWords {
  return {
    loading: formatMessage(messages, describeLayersLoading()),
    failure: formatMessage(
      messages,
      failedLoad ? describeLayersLoadFailed() : describeLayersRefreshFailed(),
    ),
    empty: formatMessage(messages, describeNoLayers()),
    skipped: formatMessage(messages, describeLayersSkipped(skipped)),
    tryAgain: messages.t("app.tryAgain", {}),
  };
}

/** Whether the catalog, or a refresh of its list, is loading. */
export function isLoading(catalog: CatalogView): boolean {
  return catalog.status === "loading" || catalog.refresh === "loading";
}

/** The failure row: what failed, or "Loading layers" while Try again retries, and Try again. */
export interface RetryRow {
  readonly text: string;
  /** Whether the text is the failure, drawn in the danger color with a warning icon. */
  readonly failed: boolean;
  /** Whether the catalog is loading, so the button is busy. */
  readonly busy: boolean;
  readonly tryAgain: string;
}

/** What the catalog status draws, in the order it draws it. Each is null when not shown. */
export interface CatalogStatusView {
  readonly retry: RetryRow | null;
  /** The plain loading line, for a first load that nobody is retrying. */
  readonly loading: string | null;
  readonly empty: string | null;
  readonly skipped: string | null;
}

/**
 * What the Layers section says about the catalog: Try again with the failure
 * (or "Loading layers" while it retries), the plain loading line, an empty
 * list, and how many definitions could not be shown. A refresh that the host
 * started and that is only loading shows nothing.
 *
 * @param catalog What the catalog is doing.
 * @param layerCount How many layers it holds, to tell an empty list from a shown one.
 * @param retry The latest look at a retry that Try again started.
 * @param words What to say.
 */
export function catalogStatusView(
  catalog: CatalogView,
  layerCount: number,
  retry: RetryLook,
  words: CatalogStatusWords,
): CatalogStatusView {
  const showsRetry = catalog.failed || retry.now;
  return {
    retry: showsRetry
      ? {
          text: retry.now ? words.loading : words.failure,
          failed: !retry.now,
          busy: isLoading(catalog),
          tryAgain: words.tryAgain,
        }
      : null,
    loading: !showsRetry && catalog.status === "loading" ? words.loading : null,
    empty: catalog.status === "ready" && layerCount === 0 ? words.empty : null,
    skipped: catalog.skipped > 0 ? words.skipped : null,
  };
}
