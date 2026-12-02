// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceIdentified,
  type IdentifyTarget,
  type LayerDefinition,
  type LayerSource,
} from "@mapcairn/core";
import type { Announce } from "../ui/LiveRegion";
import { type SessionState, withIdentified } from "./dataLayersState";
import {
  askableLayers,
  IdentifyRun,
  identifiableLayers,
  MAX_IDENTIFY_LAYERS,
  outcomeOf,
  stillCurrent,
} from "./identifyRun";

/** What a tap that asked raster layers came to. */
export interface IdentifyResult {
  /** How many layers were asked. Zero when none could be, and then nothing was requested. */
  readonly asked: number;
  /** How many features the layers that answered found, in all. */
  readonly found: number;
}

/** What an {@link IdentifyTap} reads and changes. */
export interface IdentifyTapInputs {
  /** Where each layer is asked what is at a place. */
  readonly layerSource: LayerSource;
  /** The layers' state as it is now. */
  readonly getState: () => SessionState;
  /** Changes the layers' state. */
  readonly update: (change: (state: SessionState) => SessionState) => void;
  /** Every layer in the catalogue, in order, as it is now. */
  readonly definitions: () => readonly LayerDefinition[];
  /** The clock, in epoch milliseconds. */
  readonly now: () => number;
  /** Says a result through the app-wide announcer. */
  readonly announce: () => Announce;
}

/** The tap in flight, if there is one: the requests it made, what it opens and says. */
export interface IdentifyTap {
  /**
   * Asks the raster layers that answer a tap what is at a place and opens what
   * they find, as `DataLayers.identifyAt` describes. Starting a tap cancels
   * the one in flight.
   */
  readonly identifyAt: (
    target: IdentifyTarget,
    options?: { readonly focus?: boolean },
  ) => Promise<IdentifyResult | null>;
  /** Cancels the tap in flight, if there is one, and returns whether there was one. */
  readonly cancel: () => boolean;
  /** Aborts the requests of layers that are no longer on, or whose tiles changed since they were asked. */
  readonly abortStale: () => void;
  /** Aborts the tap in flight without touching the state, for when whatever holds the tap goes away. */
  readonly dispose: () => void;
}

/** Makes an {@link IdentifyTap} with no tap in flight. */
export function createIdentifyTap(inputs: IdentifyTapInputs): IdentifyTap {
  let run: IdentifyRun | null = null;

  /** Each layer that is on and answers a tap, with the tile URL its controls give now. */
  function shownTiles(): ReadonlyMap<string, string> {
    const { enabled, controls } = inputs.getState();
    return new Map(
      identifiableLayers({
        definitions: inputs.definitions(),
        enabled,
        controls,
        now: inputs.now(),
      }).map(({ definition, tiles }) => [definition.id, tiles]),
    );
  }

  function cancel(): boolean {
    const current = run;
    if (!current) {
      return false;
    }
    run = null;
    current.cancel();
    inputs.update((previous) =>
      previous.identifying ? { ...previous, identifying: false } : previous,
    );
    return true;
  }

  async function identifyAt(
    target: IdentifyTarget,
    options: { readonly focus?: boolean } = {},
  ): Promise<IdentifyResult | null> {
    cancel();
    const { enabled, controls, tilesUnavailable } = inputs.getState();
    const available = askableLayers(
      identifiableLayers({
        definitions: inputs.definitions(),
        enabled,
        controls,
        now: inputs.now(),
      }),
      tilesUnavailable,
      target.latlng,
    );
    const asking = available.slice(0, MAX_IDENTIFY_LAYERS);
    if (asking.length === 0) {
      return { asked: 0, found: 0 };
    }
    const thisRun = new IdentifyRun();
    run = thisRun;
    inputs.update((previous) => ({ ...previous, identifying: true }));
    const answers = await Promise.all(
      asking.map((layer) =>
        thisRun.ask(inputs.layerSource, layer, target, inputs.now()),
      ),
    );
    if (run !== thisRun) {
      return null;
    }
    run = null;
    // A layer turned off or re-timed while another was still held may have
    // answered before the change, and its answer no longer describes the map.
    const outcome = outcomeOf(
      stillCurrent(answers, shownTiles()),
      available.length,
    );
    if (!outcome) {
      inputs.update((previous) => ({ ...previous, identifying: false }));
      return null;
    }
    inputs.update((previous) =>
      withIdentified(
        previous,
        outcome.entries,
        outcome.hits,
        options.focus === true,
      ),
    );
    const said = announceIdentified(outcome.report);
    if (said) {
      inputs.announce()(said.message, {
        priority: said.priority,
        keep: true,
      });
    }
    return { asked: outcome.report.asked, found: outcome.report.found };
  }

  return {
    identifyAt,
    cancel,
    abortStale() {
      run?.abortStale(shownTiles());
    },
    dispose() {
      run?.cancel();
      run = null;
    },
  };
}
