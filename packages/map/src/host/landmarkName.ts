// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";

/** The catalogue keys of the names of the interface's landmarks. */
export type LandmarkNameKey =
  | "host.map.label"
  | "tools.search.label"
  | "chrome.endStack.label"
  | "chrome.bar.label"
  | "chrome.readout.label"
  | "chrome.attribution.label"
  | "tools.measure.region"
  | "tools.draw.region";

/**
 * The name of a landmark for a map with the given label. With no label it is
 * the landmark's own name, so one map reads as it always has. With one it is
 * the name and the label together (`host.map.named`), so the same landmark of
 * two maps has two names.
 */
export function landmarkName(
  { t }: MessageCatalogue,
  key: LandmarkNameKey,
  label: string | undefined,
): string {
  const name = t(key, {});
  return label ? t("host.map.named", { name, label }) : name;
}
