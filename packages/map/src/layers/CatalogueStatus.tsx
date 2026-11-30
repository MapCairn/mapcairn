// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useMemo } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import { useMessages } from "../services";
import type { CatalogueStatusElement } from "./CatalogueStatusElement";
import { catalogueWords } from "./catalogueStatusView";
import type { CatalogueView } from "./catalogueView";

/** Props for {@link CatalogueStatus}. */
export interface CatalogueStatusProps {
  readonly catalogue: CatalogueView;
  /** How many layers the catalogue holds, to tell an empty list from a shown one. */
  readonly layerCount: number;
  /** Asks the catalogue to load again (`DataLayers.retryCatalogue`). */
  readonly onRetry: () => void;
  /**
   * Called when Try again has gone because the catalogue recovered, and it had
   * focus or had just been pressed, so the section can put focus where the
   * button was.
   */
  readonly onRecovered: () => void;
}

/**
 * What the Layers section says about the catalogue: loading, failed (or a
 * failed refresh, with the last list still shown) with Try again, empty, and
 * how many definitions could not be shown. It is plain text, not a live
 * region: `useDataLayers` says each transition once through the shared one,
 * so nothing here is read twice.
 *
 * @remarks Drawn by a private element (`CatalogueStatusElement`), which stays
 *   mounted while nothing shows, so it knows Try again had focus when it goes.
 *   This part looks up every phrase (`catalogueWords`) and hands the element
 *   what it says and what to do. Try again stays in place while it retries,
 *   busy, so focus stays on it. When the catalogue recovers it goes, and
 *   focus moves to `onRecovered`'s target, whether the retry was this
 *   button's or a refresh the host started. If a retry fails again the button
 *   is still there and keeps focus. A refresh the host started that is only
 *   loading shows nothing: the list stays as it was.
 */
export function CatalogueStatus({
  catalogue,
  layerCount,
  onRetry,
  onRecovered,
}: CatalogueStatusProps) {
  const messages = useMessages();
  const elements = useLoadedPrivateElements();
  const failedLoad = catalogue.status === "failed";
  const { skipped } = catalogue;
  const words = useMemo(
    () => catalogueWords({ failedLoad, skipped, messages }),
    [failedLoad, skipped, messages],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<CatalogueStatusElement>
      tag={elements.value.catalogueStatus}
      className={elementHost}
      configure={(status) => {
        status.catalogue = catalogue;
        status.layerCount = layerCount;
        status.words = words;
        status.retry = onRetry;
        status.recovered = onRecovered;
      }}
    />
  );
}
