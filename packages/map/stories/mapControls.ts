// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The Controls panel's inputs for the map element's own attributes. Storybook
 * cannot read the element's types here (the repository type-checks with
 * TypeScript 7, which its type reader does not know), so each control is
 * written out. A control the person leaves unset falls back to the toolbar, so
 * the toolbars and the panel never disagree about a value nobody chose.
 */
import type { MapCairnMapElement } from "../src";
import { DIRECTIONS, LOCALES, mapElement, THEMES } from "./support";

/** The attributes of `<mapcairn-map>` the panel changes live. */
export interface MapArgs {
  /** The `tools` attribute: tool names separated by spaces. */
  readonly tools?: string;
  /** The `language` attribute. */
  readonly language?: string;
  /** The `dir` attribute. */
  readonly direction?: string;
  /** The `theme` attribute. */
  readonly theme?: string;
}

/** The names of the offered values of a toolbar choice. */
function valuesOf(options: readonly { readonly value: string }[]): string[] {
  return options.map((option) => option.value);
}

/** The Controls panel's inputs for the attributes in {@link MapArgs}, with a short description each. */
export const MAP_ARG_TYPES = {
  tools: {
    control: "text",
    description:
      "The tools the map offers, as the `tools` attribute: names separated by spaces, such as `search layers draw`.",
  },
  language: {
    control: "select",
    options: valuesOf(LOCALES),
    description:
      "The language of the map's text, as the `language` attribute. Unset follows the Language toolbar.",
  },
  direction: {
    control: "inline-radio",
    options: valuesOf(DIRECTIONS),
    description:
      "The reading direction, as the `dir` attribute. Unset follows the Direction toolbar.",
  },
  theme: {
    control: "inline-radio",
    options: valuesOf(THEMES),
    description:
      "The colour theme, as the `theme` attribute. Unset follows the Theme toolbar.",
  },
} as const;

/** A whole map over fake services, from the panel's choices and the toolbar's. */
export function mapFromArgs(
  args: MapArgs,
  globals: Readonly<Record<string, unknown>>,
): MapCairnMapElement {
  return mapElement({
    tools: args.tools ?? "",
    globals: globalsWithArgs(args, globals),
  });
}

/**
 * The toolbar's choices with the panel's choices over them: a language,
 * direction or theme the person set in the panel wins, and anything unset is
 * the toolbar's.
 */
export function globalsWithArgs(
  args: MapArgs,
  globals: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return {
    ...globals,
    ...(args.theme === undefined ? {} : { theme: args.theme }),
    ...(args.language === undefined ? {} : { locale: args.language }),
    ...(args.direction === undefined ? {} : { direction: args.direction }),
  };
}
