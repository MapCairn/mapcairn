// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  matchPalette,
  type PaletteCommand,
  resolveText,
} from "@mapcairn/core";

/** One command as the dialog lists it: every text in the language in use. */
export interface PaletteRow {
  /** The command's id, which is what the dialog keeps the active row by. */
  readonly id: string;
  readonly title: string;
  /** A short state such as "On" or "Current". */
  readonly detail?: string;
  /** Why the command cannot run for now. Present means the row is disabled. */
  readonly reason?: string;
}

/** A group of rows under one heading. */
export interface PaletteGroupView {
  /** The group's id, which is what keeps two groups with one title apart. */
  readonly id: string;
  readonly title: string;
  readonly rows: readonly PaletteRow[];
}

function rowOf(
  command: PaletteCommand,
  text: (value: DefinitionText) => string,
): PaletteRow {
  const reason = command.unavailableReason?.();
  return {
    id: command.id,
    title: text(command.title),
    ...(command.detail === undefined ? {} : { detail: text(command.detail) }),
    ...(reason === undefined ? {} : { reason: text(reason) }),
  };
}

/**
 * The rows the dialog lists for a query: the commands that match, ranked by
 * `matchPalette` and grouped by the id of their group, in the order the groups
 * first appear in `commands`. The matcher groups by title, so two groups that
 * share a title are rebuilt here by id, and a group that no command matches
 * is left out.
 */
export function paletteGroupsOf(
  commands: readonly PaletteCommand[],
  messages: MessageCatalogue,
  query: string,
): readonly PaletteGroupView[] {
  const text = (value: DefinitionText) => resolveText(messages, value);
  const matches = matchPalette(
    query,
    commands.map((command) => ({
      id: command.id,
      title: text(command.title),
      group: text(command.group.title),
      keywords: (command.keywords ?? []).map(text),
    })),
  );
  const byId = new Map(commands.map((command) => [command.id, command]));
  const groups = new Map<
    string,
    { id: string; title: string; rows: PaletteRow[] }
  >();
  for (const command of commands) {
    if (!groups.has(command.group.id)) {
      groups.set(command.group.id, {
        id: command.group.id,
        title: text(command.group.title),
        rows: [],
      });
    }
  }
  for (const { id } of matches) {
    const command = byId.get(id);
    if (command !== undefined) {
      groups.get(command.group.id)?.rows.push(rowOf(command, text));
    }
  }
  return [...groups.values()].filter((group) => group.rows.length > 0);
}

/** The ids of every row, in the order the dialog shows them. */
export function rowIdsOf(groups: readonly PaletteGroupView[]): string[] {
  return groups.flatMap((group) => group.rows.map((row) => row.id));
}

/**
 * The active row once the list is read again: the one that was active when it
 * is still listed, so rows that arrive later never move it, else the first row
 * shown, which is in group order and not in rank order, and is active even with
 * an empty query, so Enter right after opening runs it. The plan's rule for
 * which row starts active (a title that starts with the query or better, else
 * the Search row, else the first row) arrives with the Search row in step 3.
 */
export function activeIdAfter(
  current: string | undefined,
  ids: readonly string[],
): string | undefined {
  return current !== undefined && ids.includes(current) ? current : ids[0];
}

/**
 * The row an arrow key makes active, wrapping at the ends. With none active,
 * Down starts at the first row and Up at the last.
 */
export function stepActiveId(
  active: string | undefined,
  ids: readonly string[],
  direction: 1 | -1,
): string | undefined {
  if (ids.length === 0) {
    return undefined;
  }
  const from = active === undefined ? -1 : ids.indexOf(active);
  if (from < 0) {
    return direction === 1 ? ids[0] : ids[ids.length - 1];
  }
  return ids[(from + direction + ids.length) % ids.length];
}

/**
 * The row Page Up or Page Down makes active: `rows` further on (negative for
 * back), stopping at the first and last rows. With none active, a page starts
 * from just before the first row going down and just after the last going up.
 */
export function pageActiveId(
  active: string | undefined,
  ids: readonly string[],
  rows: number,
): string | undefined {
  if (ids.length === 0) {
    return undefined;
  }
  const from = pageStart(active, ids, rows);
  return ids[Math.min(Math.max(from + rows, 0), ids.length - 1)];
}

/** Where a page starts from: the active row, else just outside the end the page moves away from. */
function pageStart(
  active: string | undefined,
  ids: readonly string[],
  rows: number,
): number {
  const known = active === undefined ? -1 : ids.indexOf(active);
  if (known >= 0) {
    return known;
  }
  return rows > 0 ? -1 : ids.length;
}
