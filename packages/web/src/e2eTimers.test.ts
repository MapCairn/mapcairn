// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TILE_LAYER_SLOW_MS } from "@mapcairn/adapter-maplibre";
import { describe, expect, it } from "vitest";
import * as e2eTimers from "../e2e/support/timers";

/**
 * A timer the map keeps to itself (its interface is private), read from the
 * line that declares it.
 *
 * @param file The declaring file, relative to `packages/map/src`.
 * @param name The constant's name.
 */
function declaredMs(file: string, name: string): number {
  const source = readFileSync(
    resolve(__dirname, "../../map/src", file),
    "utf8",
  );
  const found = new RegExp(`export const ${name} = ([\\d_]+);`).exec(source);
  return Number(found?.[1]?.replaceAll("_", ""));
}

describe("the browser tests' copies of the app's timers", () => {
  // The specs jump the page clock by these copies, because a spec cannot
  // import @mapcairn/map. A copy shorter than the app's timer would let an
  // absence check pass before the timer fired.
  it("match the constants in the app", () => {
    expect({
      ATTRIBUTION_HOLD_MAX_MS: e2eTimers.ATTRIBUTION_HOLD_MAX_MS,
      CONNECTION_SETTLE_MS: e2eTimers.CONNECTION_SETTLE_MS,
      IDENTIFY_FEEDBACK_MS: e2eTimers.IDENTIFY_FEEDBACK_MS,
      LONG_PRESS_DELAY_MS: e2eTimers.LONG_PRESS_DELAY_MS,
      VIEW_SETTLE_MS: e2eTimers.VIEW_SETTLE_MS,
      SCALE_BAR_IDLE_MS: e2eTimers.SCALE_BAR_IDLE_MS,
      SUGGEST_DEBOUNCE_MS: e2eTimers.SUGGEST_DEBOUNCE_MS,
      TILE_LAYER_SLOW_MS: e2eTimers.TILE_LAYER_SLOW_MS,
    }).toEqual({
      ATTRIBUTION_HOLD_MAX_MS: declaredMs(
        "chrome/Attribution/creditsSession.ts",
        "ATTRIBUTION_HOLD_MAX_MS",
      ),
      CONNECTION_SETTLE_MS: declaredMs(
        "controller/banners.ts",
        "CONNECTION_SETTLE_MS",
      ),
      IDENTIFY_FEEDBACK_MS: declaredMs(
        "layers/identifyFeedback.ts",
        "IDENTIFY_FEEDBACK_MS",
      ),
      LONG_PRESS_DELAY_MS: declaredMs(
        "host/useLongPress.ts",
        "LONG_PRESS_DELAY_MS",
      ),
      VIEW_SETTLE_MS: declaredMs(
        "layers/mapDataLayersBinding.ts",
        "VIEW_SETTLE_MS",
      ),
      SCALE_BAR_IDLE_MS: declaredMs(
        "chrome/MapReadout/scaleFade.ts",
        "SCALE_BAR_IDLE_MS",
      ),
      SUGGEST_DEBOUNCE_MS: declaredMs(
        "tools/SearchPill/suggestionsSession.ts",
        "SUGGEST_DEBOUNCE_MS",
      ),
      TILE_LAYER_SLOW_MS,
    });
  });
});
