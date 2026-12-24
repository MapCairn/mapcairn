// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceDetailError,
  announceDetailShown,
  type LayerDefinition,
  type LayerFeature,
  type LayerSource,
} from "@mapcairn/core";
import { createAbortable } from "../session/sessionPlumbing";
import type { Announce } from "../ui/LiveRegion";
import type { SessionState } from "./dataLayersState";
import { errorKind } from "./layerStatus";
import type { DetailState } from "./layerTypes";

/** What a {@link DetailRequest} reads and changes. */
export interface DetailRequestInputs {
  /** Where the affected area is asked for. */
  readonly layerSource: LayerSource;
  /** Changes the layers' state. */
  readonly update: (change: (state: SessionState) => SessionState) => void;
  /** Says a result through the app-wide announcer. */
  readonly announce: () => Announce;
}

/** The one request for an open card's affected area, and what it shows and says. */
export interface DetailRequest {
  /**
   * Asks for the affected area of a loaded feature and shows it as loading,
   * replacing any area already shown or being fetched. It says once when the
   * area is shown and once, assertively, when the request fails.
   */
  readonly show: (definition: LayerDefinition, feature: LayerFeature) => void;
  /** Cancels the request if it is still running and closes the area. */
  readonly hide: () => void;
  /** Cancels the request if it is still running, and leaves the state as it is. */
  readonly abort: () => void;
}

/** Makes a {@link DetailRequest} with nothing in flight. */
export function createDetailRequest(
  inputs: DetailRequestInputs,
): DetailRequest {
  const request = createAbortable();

  function show(definition: LayerDefinition, feature: LayerFeature): void {
    const controller = request.next();
    const finish = (detail: Partial<DetailState>) => {
      inputs.update((previous) =>
        previous.detail
          ? { ...previous, detail: { ...previous.detail, ...detail } }
          : previous,
      );
    };
    inputs.update((previous) => ({
      ...previous,
      detail: {
        layerId: definition.id,
        featureId: feature.id,
        status: "loading",
        shapes: [],
      },
    }));
    // Inside a promise, so a host's source that throws is a failure like any other.
    new Promise<readonly LayerFeature[]>((resolve) => {
      resolve(
        inputs.layerSource.loadDetail({
          definition,
          feature,
          signal: controller.signal,
        }),
      );
    }).then(
      (shapes) => {
        if (controller.signal.aborted) {
          return;
        }
        finish({ status: "shown", shapes });
        inputs.announce()(
          announceDetailShown(String(feature.fields.title ?? "")),
          { priority: "polite" },
        );
      },
      (error: unknown) => {
        if (errorKind(error) === "aborted" || controller.signal.aborted) {
          return;
        }
        finish({ status: "error", shapes: [] });
        inputs.announce()(announceDetailError(), { priority: "assertive" });
      },
    );
  }

  return {
    show,
    hide() {
      request.abort();
      inputs.update((previous) => ({ ...previous, detail: null }));
    },
    abort: request.abort,
  };
}
