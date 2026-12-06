// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapTool } from "./tools";
import type { MapCairnOptions } from "./types";

/** An option that is shown only in Settings, with whether the page gave it a value. */
interface SettingsOption {
  readonly name: string;
  readonly given: (options: MapCairnOptions) => boolean;
}

const SETTINGS_OPTIONS: readonly SettingsOption[] = [
  { name: "languages", given: ({ languages }) => (languages?.length ?? 0) > 0 },
  { name: "privacyHref", given: ({ privacyHref }) => Boolean(privacyHref) },
  {
    name: "notes.privacy",
    given: ({ notes }) => notes?.privacy !== undefined,
  },
  { name: "about", given: ({ about }) => about !== undefined },
];

function layersGiven({ layers }: MapCairnOptions): boolean {
  return typeof layers === "function" || (layers?.length ?? 0) > 0;
}

function nowhere(name: string, tool: MapTool, shown: string): string {
  return `${name}: given, but "${tool}" is not in tools, so ${shown}. Add "${tool}" to tools, or remove ${name}.`;
}

/**
 * Warns, once for each, of an option the page gave that has nowhere to appear
 * on this map, and of the deprecated tour. The map still mounts: the option is
 * only ignored, so a page that sets it before it names the tool is not stuck.
 *
 * @param tools The tools as {@link validateTools} returns them, so a deprecated
 *   name has already been read as the tool it is now.
 */
export function warnOfOptionsWithNowhereToShow(
  options: MapCairnOptions,
  tools: ReadonlySet<MapTool>,
): void {
  if (options.tour !== undefined) {
    console.warn(
      "tour: the first-visit tour is deprecated and will be removed in a later release. Remove tour.",
    );
  }
  if (!tools.has("layers") && layersGiven(options)) {
    console.warn(nowhere("layers", "layers", "they are not shown"));
  }
  if (tools.has("settings")) {
    return;
  }
  for (const { name, given } of SETTINGS_OPTIONS) {
    if (given(options)) {
      console.warn(nowhere(name, "settings", "there is nowhere to show it"));
    }
  }
}
