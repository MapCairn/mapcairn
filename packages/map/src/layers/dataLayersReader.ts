// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { AttributionEntry } from "@mapcairn/core";
import { memoLast } from "../lit/memoLast";
import { catalogueView } from "./catalogueView";
import type { DataLayers } from "./dataLayers";
import type { DataLayersSession } from "./dataLayersSession";
import {
  choicesOf,
  creditsOf,
  layerStates,
  selectedOf,
  turnedOffOf,
  urlValueOf,
} from "./dataLayersView";
import { inStackOrder } from "./layerStack";

/** The data layers as the interface reads them, for any reader. */
export interface DataLayersReader {
  /**
   * The layers' state and every action on them, in the order `language`
   * sorts. The same object until the session's state, the language or the
   * year of the credits changes, so a reader can compare it.
   */
  read(language: string): DataLayers;
}

/**
 * Reads a data layers session as {@link DataLayers}, with no framework: each
 * part of the view is kept while what it is made from is the same, so a
 * reader that is told of a change draws only what moved. It never starts or
 * stops the session (see `DataLayersSession.connect`).
 *
 * @param session The session the map's mount made.
 */
export function createDataLayersReader(
  session: DataLayersSession,
): DataLayersReader {
  const { now } = session;
  let collated: { language: string; collator: Intl.Collator } | undefined;
  const statusMemo = memoLast<DataLayers["catalogue"]>();
  const layersMemo = memoLast<DataLayers["layers"]>();
  const selectedMemo = memoLast<DataLayers["selected"]>();
  const choicesMemo = memoLast<DataLayers["choices"]>();
  const turnedOffMemo = memoLast<DataLayers["turnedOff"]>();
  const orderMemo = memoLast<DataLayers["order"]>();
  const urlMemo = memoLast<DataLayers["urlValue"]>();
  const creditsMemo = memoLast<readonly AttributionEntry[]>();
  const wholeMemo = memoLast<DataLayers>();

  return {
    read(language) {
      if (collated?.language !== language) {
        collated = { language, collator: new Intl.Collator(language) };
      }
      const { collator } = collated;
      const snapshot = session.getSnapshot();
      const { state, catalogue, awaited, definitions, byId } = snapshot;
      const year = String(new Date(now()).getUTCFullYear());
      return wholeMemo([snapshot, collator, year], () => {
        const layers = layersMemo([collator, definitions, state], () =>
          layerStates(definitions, state, collator),
        );
        return {
          layers,
          catalogue: statusMemo([catalogue, awaited], () =>
            catalogueView(catalogue, awaited),
          ),
          retryCatalogue: session.retryCatalogue,
          selected: selectedMemo(
            [layers, state.identified, state.selection],
            () => selectedOf(layers, state.identified, state.selection),
          ),
          choices: choicesMemo([layers, state.identified, state.choices], () =>
            choicesOf(layers, state.identified, state.choices),
          ),
          detail: state.detail,
          focusRequest: state.focusRequest,
          focusPending: state.focusRequest > state.focusHandled,
          consumeFocus: session.consumeFocus,
          order: orderMemo([layers, state.enabled], () =>
            inStackOrder(layers, state.enabled).reverse(),
          ),
          urlValue: urlMemo([state.enabled, state.controls, state.link], () =>
            urlValueOf(state.enabled, state.controls, state.link),
          ),
          credits: creditsMemo([state.enabled, byId, year], () =>
            creditsOf(state.enabled, byId, year),
          ),
          now,
          setEnabled: session.setEnabled,
          turnOff: session.turnOff,
          turnedOff: turnedOffMemo([state.undo, state.enabled, byId], () =>
            turnedOffOf(state.undo, state.enabled, byId),
          ),
          undoTurnOff: session.undoTurnOff,
          moveLayer: session.moveLayer,
          setControl: session.setControl,
          setSort: session.setSort,
          retry: session.retry,
          reportTilesSlow: session.reportTilesSlow,
          reportTilesUnavailable: session.reportTilesUnavailable,
          reportTilesWrongFormat: session.reportTilesWrongFormat,
          reportTilesRecovered: session.reportTilesRecovered,
          select: session.select,
          choose: session.choose,
          identifyAt: session.identifyAt,
          cancelIdentify: session.cancelIdentify,
          identifying: state.identifying,
          backToChoices: session.backToChoices,
          setView: session.setView,
          showDetail: session.showDetail,
          hideDetail: session.hideDetail,
        };
      });
    },
  };
}
