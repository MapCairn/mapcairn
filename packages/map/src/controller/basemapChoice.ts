// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  type BasemapDefinition,
  type ResolvedTheme,
  resolveBasemapFor,
  type SettingsStore,
} from "@mapcairn/core";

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

  const offered = (id: string | null | undefined): boolean =>
    typeof id === "string" && basemaps.get(id) !== undefined;
  const resolve = (id: string | null): string =>
    resolveBasemapFor(basemaps, id, theme()).id;
  /** The basemap without a pick still loading: what the link is written with. */
  const settled = (): string => {
    const requested = pageChange ?? link ?? settings.get().basemapId;
    return resolve(offered(requested) ? (requested ?? null) : page);
  };
  const shown = (): string =>
    pending === undefined ? settled() : resolve(pending);
  const save = (id: string): void => {
    link = undefined;
    pageChange = undefined;
    pending = undefined;
    settings.set({ basemapId: id });
  };

  return {
    settled,
    shown,
    choose: (id: string): void => {
      if (pending === undefined && resolve(id) === shown()) {
        save(id);
      } else {
        pending = id;
      }
    },
    applied: ({ id }: BasemapDefinition): void => {
      if (pending !== undefined && resolve(pending) === id) {
        save(pending);
      }
    },
    setByPage: (id: string): void => {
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
