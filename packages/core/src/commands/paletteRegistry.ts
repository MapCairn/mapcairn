// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  PaletteCommand,
  PaletteGroup,
  PaletteSource,
} from "./paletteTypes";

/**
 * Who registered a source. A host's commands always beat the SDK's, whatever
 * the order of registration.
 *
 * @internal
 */
export type PaletteRegistryTier = "sdk" | "host";

/**
 * The sources of palette commands and the one list they resolve to.
 *
 * @internal
 */
export interface PaletteRegistry {
  /**
   * Adds a source to a tier.
   *
   * @returns A function that removes this registration; calling it again does
   *   nothing.
   */
  register(tier: PaletteRegistryTier, source: PaletteSource): () => void;
  /**
   * Reads every source and returns the enabled commands in display order.
   * Commands are deduplicated by id first (a host's beats the SDK's, and the
   * later registration beats the earlier one in a tier, keeping the place of
   * the first), then those whose `enabledWhen` is false are left out. Each
   * command's group is the resolved one, ordered SDK groups first.
   */
  commands(): readonly PaletteCommand[];
}

interface Registration {
  readonly tier: PaletteRegistryTier;
  readonly source: PaletteSource;
}

/** The rank of a group the SDK defines, which comes before a host's own. */
const SDK_GROUP_RANK = 0;

/** The rank of a group only a host defines. */
const HOST_GROUP_RANK = 1;

function firstGroupsById(
  commands: readonly PaletteCommand[],
): Map<string, PaletteGroup> {
  const groups = new Map<string, PaletteGroup>();
  for (const command of commands) {
    if (!groups.has(command.group.id)) {
      groups.set(command.group.id, command.group);
    }
  }
  return groups;
}

function isEnabled(command: PaletteCommand): boolean {
  return command.enabledWhen === undefined || command.enabledWhen();
}

/**
 * Builds an empty registry. It is a plain factory and not a port: no engine
 * or browser stands behind it and it has one implementation.
 *
 * @internal
 */
export function createPaletteRegistry(): PaletteRegistry {
  const registrations: Registration[] = [];

  function read(tier: PaletteRegistryTier): PaletteCommand[] {
    return registrations
      .filter((registration) => registration.tier === tier)
      .flatMap((registration) => [...registration.source()]);
  }

  function commands(): readonly PaletteCommand[] {
    const sdk = read("sdk");
    const host = read("host");
    const sdkGroups = firstGroupsById(sdk);
    const byId = new Map<string, PaletteCommand>();
    for (const command of [...sdk, ...host]) {
      byId.set(command.id, command);
    }
    const enabled = [...byId.values()].filter(isEnabled);
    const hostGroups = firstGroupsById(enabled);
    const resolved = enabled.map((command) => ({
      ...command,
      group:
        sdkGroups.get(command.group.id) ??
        hostGroups.get(command.group.id) ??
        command.group,
    }));
    return orderByGroup(resolved, new Set(sdkGroups.keys()));
  }

  return {
    register(tier, source) {
      const registration: Registration = { tier, source };
      registrations.push(registration);
      return () => {
        const index = registrations.indexOf(registration);
        if (index >= 0) {
          registrations.splice(index, 1);
        }
      };
    },
    commands,
  };
}

/**
 * Sorts commands into their groups: SDK groups before the groups only a host
 * defines, then by `order`, then by where the group first appears. Commands
 * keep their order inside a group.
 */
function orderByGroup(
  commands: readonly PaletteCommand[],
  sdkGroupIds: ReadonlySet<string>,
): PaletteCommand[] {
  const firstUse = new Map<string, number>();
  commands.forEach((command, index) => {
    if (!firstUse.has(command.group.id)) {
      firstUse.set(command.group.id, index);
    }
  });
  const rank = (command: PaletteCommand): readonly number[] => [
    sdkGroupIds.has(command.group.id) ? SDK_GROUP_RANK : HOST_GROUP_RANK,
    command.group.order,
    firstUse.get(command.group.id) ?? 0,
  ];
  return commands
    .map((command, index) => ({ command, index, rank: rank(command) }))
    .sort((a, b) => compareRanks(a.rank, b.rank) || a.index - b.index)
    .map((entry) => entry.command);
}

function compareRanks(a: readonly number[], b: readonly number[]): number {
  for (let position = 0; position < a.length; position += 1) {
    const difference = (a[position] ?? 0) - (b[position] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}
