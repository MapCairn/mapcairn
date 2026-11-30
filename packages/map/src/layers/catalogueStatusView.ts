// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  describeLayersLoadFailed,
  describeLayersLoading,
  describeLayersRefreshFailed,
  describeLayersSkipped,
  describeNoLayers,
  formatMessage,
  type MessageCatalogue,
} from "@mapcairn/core";
import type { RetryLook } from "./catalogueRetry";
import type { CatalogueView } from "./catalogueView";

/** Every phrase the catalogue status can say, looked up in the active catalogue. */
export interface CatalogueStatusWords {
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

/** What {@link catalogueWords} reads. */
export interface CatalogueWordsInput {
  /** Whether the catalogue itself failed to load, rather than only a refresh of its list. */
  readonly failedLoad: boolean;
  /** How many definitions were left out. */
  readonly skipped: number;
  readonly messages: MessageCatalogue;
}

/** Looks up what the catalogue status may say. */
export function catalogueWords({
  failedLoad,
  skipped,
  messages,
}: CatalogueWordsInput): CatalogueStatusWords {
  return {
    loading: formatMessage(messages, describeLayersLoading()),
    failure: formatMessage(
      messages,
      failedLoad ? describeLayersLoadFailed() : describeLayersRefreshFailed(),
    ),
    empty: formatMessage(messages, describeNoLayers()),
    skipped: formatMessage(messages, describeLayersSkipped(skipped)),
    tryAgain: messages.t("layers.tryAgain", {}),
  };
}

/** Whether the catalogue, or a refresh of its list, is loading. */
export function isLoading(catalogue: CatalogueView): boolean {
  return catalogue.status === "loading" || catalogue.refresh === "loading";
}

/** The failure row: what failed, or "Loading layers" while Try again retries, and Try again. */
export interface RetryRow {
  readonly text: string;
  /** Whether the text is the failure, drawn in the danger colour with a warning icon. */
  readonly failed: boolean;
  /** Whether the catalogue is loading, so the button is busy. */
  readonly busy: boolean;
  readonly tryAgain: string;
}

/** What the catalogue status draws, in the order it draws it. Each is null when not shown. */
export interface CatalogueStatusView {
  readonly retry: RetryRow | null;
  /** The plain loading line, for a first load that nobody is retrying. */
  readonly loading: string | null;
  readonly empty: string | null;
  readonly skipped: string | null;
}

/**
 * What the Layers section says about the catalogue: Try again with the failure
 * (or "Loading layers" while it retries), the plain loading line, an empty
 * list, and how many definitions could not be shown. A refresh that the host
 * started and that is only loading shows nothing.
 *
 * @param catalogue What the catalogue is doing.
 * @param layerCount How many layers it holds, to tell an empty list from a shown one.
 * @param retry The latest look at a retry that Try again started.
 * @param words What to say.
 */
export function catalogueStatusView(
  catalogue: CatalogueView,
  layerCount: number,
  retry: RetryLook,
  words: CatalogueStatusWords,
): CatalogueStatusView {
  const showsRetry = catalogue.failed || retry.now;
  return {
    retry: showsRetry
      ? {
          text: retry.now ? words.loading : words.failure,
          failed: !retry.now,
          busy: isLoading(catalogue),
          tryAgain: words.tryAgain,
        }
      : null,
    loading:
      !showsRetry && catalogue.status === "loading" ? words.loading : null,
    empty:
      catalogue.status === "ready" && layerCount === 0 ? words.empty : null,
    skipped: catalogue.skipped > 0 ? words.skipped : null,
  };
}
