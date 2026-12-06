// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceProjection,
  type MapProjection,
  type MessageKey,
  type PaletteCommand,
  type PaletteGroup,
  type SettingsStore,
  type ThemeChoice,
  type UnitSystem,
} from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion";
import { MAP_SHAPE_GROUP, THEME_GROUP, UNITS_GROUP } from "./sdkGroups";

/** What the settings' commands read and write. */
export interface SettingCommandInputs {
  /** Holds the choices the commands change. */
  readonly settings: Pick<SettingsStore, "get" | "set">;
  /** Says a message, as the map shape field says the shape chosen. */
  readonly announce: Announce;
}

/** One choice of a setting: the value it sets and the words of its command. */
type Choice<Value extends string> = readonly [Value, MessageKey];

/** One setting as a group of commands, one for each of its choices. */
interface Setting<Value extends string> {
  /** The prefix of each command's id, which ends with the choice's value. */
  readonly idPrefix: string;
  readonly group: PaletteGroup;
  readonly choices: readonly Choice<Value>[];
  /** The value in force now. */
  readonly current: () => Value;
  /** Sets the value. */
  readonly set: (value: Value) => void;
}

function settingCommands<Value extends string>({
  idPrefix,
  group,
  choices,
  current,
  set,
}: Setting<Value>): readonly PaletteCommand[] {
  const now = current();
  return choices.map(([value, title]) => ({
    id: `${idPrefix}${value}`,
    title,
    group,
    ...(value === now ? { detail: "palette.detail.current" } : {}),
    run: () => set(value),
  }));
}

const THEMES: readonly Choice<ThemeChoice>[] = [
  ["light", "settings.theme.light"],
  ["dark", "settings.theme.dark"],
  ["system", "settings.theme.system"],
];

const UNITS: readonly Choice<UnitSystem>[] = [
  ["metric", "settings.units.metric"],
  ["imperial", "settings.units.imperial"],
];

const SHAPES: readonly Choice<MapProjection>[] = [
  ["flat", "settings.mapShape.flat"],
  ["globe", "settings.mapShape.globe"],
];

/** Light, Dark and System, marking the choice in force. */
export function themeCommands({
  settings,
}: SettingCommandInputs): readonly PaletteCommand[] {
  return settingCommands({
    idPrefix: "mapcairn.theme.",
    group: THEME_GROUP,
    choices: THEMES,
    current: () => settings.get().theme,
    set: (theme) => settings.set({ theme }),
  });
}

/** Metric and Imperial, marking the choice in force. */
export function unitCommands({
  settings,
}: SettingCommandInputs): readonly PaletteCommand[] {
  return settingCommands({
    idPrefix: "mapcairn.units.",
    group: UNITS_GROUP,
    choices: UNITS,
    current: () => settings.get().units,
    set: (units) => settings.set({ units }),
  });
}

/** Flat and Globe, marking the shape in force and saying the one chosen. */
export function mapShapeCommands({
  settings,
  announce,
}: SettingCommandInputs): readonly PaletteCommand[] {
  return settingCommands({
    idPrefix: "mapcairn.shape.",
    group: MAP_SHAPE_GROUP,
    choices: SHAPES,
    current: () => settings.get().projection,
    set: (projection) => {
      settings.set({ projection });
      announce(announceProjection(projection));
    },
  });
}
