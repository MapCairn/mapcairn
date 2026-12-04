// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { appIconPath } from "./appIcons";
import * as styles from "./DesignGuide.css";
import type { FontGateResult } from "./fontGate";

/** The font gate's state: `pending` until the check has a result, then `true` or `false`. */
export type GateState = "pending" | "true" | "false";

/** The icon path of each state: a spinner, a tick and a warning. */
export const GATE_ICON_PATHS: Readonly<Record<GateState, string>> = {
  pending: appIconPath("CircleNotch"),
  true: appIconPath("CheckCircle"),
  false: appIconPath("Warning"),
};

/** The gate's state for a result that may not have arrived yet. */
export function gateState(result: FontGateResult | null): GateState {
  if (result === null) {
    return "pending";
  }
  return result.loaded ? "true" : "false";
}

/** The gate's result in words. */
export function gateMessage(result: FontGateResult | null): string {
  if (result === null) {
    return "Checking which font is rendering";
  }
  if (result.loaded) {
    return "IBM Plex Sans loaded";
  }
  return `IBM Plex Sans did not load. The page is showing the fallback face. ${result.reason}`;
}

/** What marks the gate's message, which the page's script rewrites. */
export const GATE_MESSAGE_ATTRIBUTE = "data-font-gate-message";

/** What marks the gate's icon, whose path the page's script swaps. */
export const GATE_ICON_ATTRIBUTE = "data-font-gate-icon";

/**
 * Shows a result on the gate the server wrote: `data-font-loaded`, the words,
 * the icon and the failed look. The e2e suite waits on the attribute.
 */
export function showFontGate(
  gate: Element,
  result: FontGateResult | null,
): void {
  const state = gateState(result);
  gate.setAttribute("data-font-loaded", state);
  gate.classList.toggle(styles.fontGateFailed, state === "false");
  const message = gate.querySelector(`[${GATE_MESSAGE_ATTRIBUTE}]`);
  if (message !== null) {
    message.textContent = gateMessage(result);
  }
  gate
    .querySelector(`[${GATE_ICON_ATTRIBUTE}] path`)
    ?.setAttribute("d", GATE_ICON_PATHS[state]);
}
