// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  LayersUrlState,
  SettingsStore,
  UrlState,
  UrlStateValue,
  ViewState,
} from "@mapcairn/core";

/** Quiet time after the map stops before the view is saved for next time. */
export const SAVE_VIEW_DELAY_MS = 1000;

/** What the link and the saved view are kept from, as the map starts. */
export interface LinkAndSavedViewOptions {
  readonly url: UrlState;
  readonly settings: SettingsStore;
  readonly view: ViewState;
  readonly basemapId: string;
  /** The layers the shared link named, kept in it until the map reports its own. */
  readonly layers: LayersUrlState | undefined;
}

/**
 * Keeps the shareable link and the saved view in step with one map. The link
 * is replaced whole, with the view, the basemap and the layers, and only after
 * a change. The view is saved as `lastView` after
 * {@link SAVE_VIEW_DELAY_MS} of quiet, and at once on `dispose`.
 */
export function createLinkAndSavedView({
  url,
  settings,
  ...start
}: LinkAndSavedViewOptions) {
  let { view, basemapId, layers } = start;
  let layersReported = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const linkState = (): UrlStateValue => ({
    view,
    basemapId,
    ...(layers === undefined ? {} : { layers }),
  });
  const writeLink = (): void => {
    url.write(linkState());
  };
  const saveView = (): void => {
    timer = undefined;
    settings.set({ lastView: view });
  };

  return {
    linkState,
    viewChanged: (next: ViewState): void => {
      view = next;
      writeLink();
      clearTimeout(timer);
      timer = setTimeout(saveView, SAVE_VIEW_DELAY_MS);
    },
    basemapShown: (id: string): void => {
      if (id !== basemapId) {
        basemapId = id;
        writeLink();
      }
    },
    layersChanged: (next: LayersUrlState): void => {
      const changed = layersReported && next !== layers;
      layersReported = true;
      layers = next;
      if (changed) {
        writeLink();
      }
    },
    dispose: (): void => {
      if (timer !== undefined) {
        clearTimeout(timer);
        saveView();
      }
    },
  };
}
