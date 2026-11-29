// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SurfaceAction, SurfaceKind, SurfaceState } from "@mapcairn/core";
import type { Surfaces } from "./surfaces";

/** A tool that stays under way while a sheet is open over it. */
export interface KeptToolDefinition {
  /** The surface that is the open tool. */
  readonly surface: SurfaceKind;
  readonly start: () => SurfaceAction;
  readonly stop: () => SurfaceAction;
  /** Whether the open sheet goes back to the tool when it closes. */
  readonly resumes: (state: SurfaceState) => boolean;
  /** Drops what was not finished, once the tool has been left. */
  readonly discard: () => void;
}

/**
 * One such tool of one map: opening and ending it, and dropping what was not
 * finished when it is left. A sheet opened over it does not leave it.
 */
export function createKeptTool(
  surfaces: Surfaces,
  { surface, start, stop, resumes, discard }: KeptToolDefinition,
) {
  let kept = false;
  const isOpen = (): boolean => surfaces.current().surface === surface;
  const keeps = (state: SurfaceState): boolean =>
    state.surface === surface || (state.surface === "sheet" && resumes(state));
  const finish = (): void => {
    surfaces.closeExplicitly(stop());
  };
  return {
    isOpen,
    finish,
    toggle: (): void => {
      if (isOpen()) {
        finish();
      } else {
        surfaces.dispatch(start());
      }
    },
    /** Call after every change of surface. */
    discardIfLeft: (): void => {
      const keeping = keeps(surfaces.current());
      if (kept && !keeping) {
        discard();
      }
      kept = keeping;
    },
  };
}
