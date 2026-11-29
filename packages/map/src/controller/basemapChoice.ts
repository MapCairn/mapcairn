// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  type BasemapDefinition,
  type ResolvedTheme,
  resolveBasemapFor,
  type SettingsStore,
} from "@mapcairn/core";
import type { BasemapFailureView } from "./types";

/** A basemap that could not be drawn, and the one the map kept. */
interface BasemapFailure {
  /** The id of the basemap the map kept drawing. */
  readonly kept: string;
  /** The map could not start on the basemap, so `kept` is the theme's default. */
  readonly atMount: boolean;
  /** Every tile of the basemap failed. */
  readonly unavailable: boolean;
  /** What the interface reads. One object for the life of the failure, so the state compares equal. */
  readonly view: BasemapFailureView;
}

/** What a basemap choice is made from. */
export interface BasemapChoiceOptions {
  readonly basemaps: BasemapCatalogue;
  readonly settings: SettingsStore;
  /** The theme shown, which picks the default basemap. */
  readonly theme: () => ResolvedTheme;
  /** The basemap the shared link names, if it names one. */
  readonly linked: string | undefined;
  /** The basemap the page wrote, or null. */
  readonly page: string | null;
}

/**
 * Which basemap one map shows: a later change by the page, else the shared
 * link, else the saved choice, else what the page wrote, else the default for
 * the theme. An id that names no basemap on offer counts as no choice. A
 * person's pick is saved once the map has loaded it, so a basemap that cannot
 * load is never saved or written to the link.
 */
export function createBasemapChoice({
  basemaps,
  settings,
  theme,
  linked,
  page,
}: BasemapChoiceOptions) {
  let link = linked;
  let pageChange: string | undefined;
  let pending: string | undefined;
  let seenTheme = theme();
  let failure: BasemapFailure | null = null;
  let previous: string | undefined;
  // The last pick the person saved here and what it replaced, so a pick whose
  // provider turns out to be down is undone.
  let chosen: { readonly id: string; readonly before: string | null } | null =
    null;

  const offered = (id: string | null | undefined): boolean =>
    typeof id === "string" && basemaps.get(id) !== undefined;
  const resolve = (id: string | null): string =>
    resolveBasemapFor(basemaps, id, theme()).id;
  /** The basemap without a pick still loading: what the link is written with. */
  const settled = (): string =>
    resolve([pageChange, link, settings.get().basemapId].find(offered) ?? page);
  const shown = (): string =>
    pending === undefined ? settled() : resolve(pending);
  // What the map draws once nothing is loading. `previous` is the basemap
  // drawn before it, for one that proves to be down to go back to.
  let drawn = settled();
  /** What the map draws: the one it kept while a failure is shown. */
  const current = (): string => failure?.kept ?? shown();
  const save = (id: string): void => {
    link = undefined;
    pageChange = undefined;
    pending = undefined;
    settings.set({ basemapId: id });
  };
  const saveChoice = (id: string): void => {
    const resolved = resolve(id);
    // Pressing the basemap that is already saved changes nothing, so what an
    // outage would put back stays what it was before that pick.
    if (settings.get().basemapId !== resolved) {
      chosen = { id: resolved, before: settings.get().basemapId };
    }
    save(id);
  };
  const keep = (
    which: BasemapDefinition,
    kept: string,
    reason: Pick<BasemapFailure, "atMount" | "unavailable">,
  ): void => {
    drawn = kept;
    failure = {
      kept,
      ...reason,
      view: {
        id: which.id,
        name: which.name,
        unavailable: reason.unavailable,
        stayed: kept === which.id,
      },
    };
  };

  return {
    settled,
    shown,
    current,
    failureView: (): BasemapFailureView | null => failure?.view ?? null,
    choose: (id: string): void => {
      // Picking what the map already draws, after a failed swap, loads
      // nothing, so nothing would save it later.
      const onKept = failure !== null && resolve(id) === failure.kept;
      failure = null;
      if (onKept || (pending === undefined && resolve(id) === shown())) {
        saveChoice(id);
      } else {
        pending = id;
      }
    },
    applied: ({ id }: BasemapDefinition): void => {
      if (id !== drawn) {
        previous = drawn;
      }
      drawn = id;
      if (pending !== undefined && resolve(pending) === id) {
        saveChoice(pending);
      }
    },
    failed: (which: BasemapDefinition, kept: BasemapDefinition): void => {
      keep(which, kept.id, { atMount: false, unavailable: false });
    },
    /** A map that could not start on a basemap other than the default falls back to the default. */
    startFailed: (which: BasemapDefinition): void => {
      const fallback = resolveBasemapFor(basemaps, null, theme()).id;
      if (which.id !== fallback) {
        keep(which, fallback, { atMount: true, unavailable: false });
      }
    },
    /** Every tile of a basemap failed. */
    unavailable: (
      which: BasemapDefinition,
      down: ReadonlySet<string>,
    ): void => {
      // Read before the pick is undone below, which changes what is shown.
      const isCurrent = which.id === current();
      if (chosen?.id === which.id) {
        if (resolve(settings.get().basemapId) === which.id) {
          settings.set({ basemapId: chosen.before });
        }
        chosen = null;
      }
      // A report about a basemap that is no longer the one drawn is late.
      if (!isCurrent) {
        return;
      }
      const fallback = [previous, resolve(null)].find(
        (candidate) =>
          candidate !== undefined &&
          candidate !== which.id &&
          !down.has(candidate),
      );
      keep(which, fallback ?? which.id, { atMount: false, unavailable: true });
    },
    /** Drops the failure, so the picker shows what is saved again. */
    goBack: (): void => {
      const dropped = failure;
      pending = undefined;
      failure = null;
      // The basemap the map kept becomes the choice, unless it is what is
      // shown already: a visitor following the theme stays a follower.
      if (
        (dropped?.atMount || dropped?.unavailable) &&
        dropped.kept !== settled()
      ) {
        save(dropped.kept);
      }
    },
    setByPage: (id: string): void => {
      // A new request, so a failure of the last one is over.
      failure = null;
      pending = undefined;
      pageChange = id;
    },
    /** A person with no saved choice who changes the theme follows it again. */
    followTheme: (): void => {
      if (theme() === seenTheme) {
        return;
      }
      seenTheme = theme();
      if (settings.get().basemapId === null) {
        link = undefined;
      }
    },
  };
}
