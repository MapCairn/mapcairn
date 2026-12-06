// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  matchPalette,
  type PaletteCommand,
  type PaletteMatchTier,
  resolveText,
} from "@mapcairn/core";
import { SEARCH_ROW_ID, type SearchRow } from "./paletteSearch";

/** One command as the dialog lists it: every text in the language in use. */
export interface PaletteRow {
  /** The command's id, which is what the dialog keeps the active row by. */
  readonly id: string;
  readonly title: string;
  /** A short state such as "On" or "Current". */
  readonly detail?: string;
  /** Why the command cannot run for now. Present means the row is disabled. */
  readonly reason?: string;
  /** How well the row matched the query. */
  readonly tier: PaletteMatchTier;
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
  tier: PaletteMatchTier,
  text: (value: DefinitionText) => string,
): PaletteRow {
  const reason = command.unavailableReason?.();
  return {
    id: command.id,
    title: text(command.title),
    ...(command.detail === undefined ? {} : { detail: text(command.detail) }),
    ...(reason === undefined ? {} : { reason: text(reason) }),
    tier,
  };
}

/** The group of the Search row, with its one row. It is never matched: it holds the text itself. */
function placesGroupOf(
  { command, first }: SearchRow,
  text: (value: DefinitionText) => string,
): PaletteGroupView {
  return {
    id: command.group.id,
    title: text(command.group.title),
    rows: [rowOf(command, first ? "exact" : "other", text)],
  };
}

/**
 * The rows the dialog lists for a query: the commands that match, ranked by
 * `matchPalette` and grouped by the id of their group, in the order the groups
 * first appear in `commands`. The matcher groups by title, so two groups that
 * share a title are rebuilt here by id, and a group that no command matches
 * is left out. The Search row, when there is one, is never matched: its group
 * follows the others, or comes first when the text reads as coordinates.
 */
export function paletteGroupsOf(
  commands: readonly PaletteCommand[],
  messages: MessageCatalogue,
  query: string,
  search?: SearchRow,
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
  for (const { id, tier } of matches) {
    const command = byId.get(id);
    if (command !== undefined) {
      groups.get(command.group.id)?.rows.push(rowOf(command, tier, text));
    }
  }
  const listed = [...groups.values()].filter((group) => group.rows.length > 0);
  if (search === undefined) {
    return listed;
  }
  const places = placesGroupOf(search, text);
  return search.first ? [places, ...listed] : [...listed, places];
}

/** The ids of every row, in the order the dialog shows them. */
export function rowIdsOf(groups: readonly PaletteGroupView[]): string[] {
  return groups.flatMap((group) => group.rows.map((row) => row.id));
}

/** The match tiers from best to worst. */
const TIERS: readonly PaletteMatchTier[] = [
  "exact",
  "titleStart",
  "title",
  "other",
];

/** The worst tier that still counts as every word found in a title. */
const TITLE_RANK = TIERS.indexOf("title");

/**
 * The active row once the list is read again: the one that was active when it
 * is still listed, so rows that arrive later never move it. Otherwise the
 * best-ranked row across all groups when its tier is `title` or better (every
 * word of the query is in its title), the first shown among equals, which
 * holds for every row of an empty query, so Enter right after opening runs
 * the first; else the Search row, when there is one; else the first row. The
 * Search row ranks as `exact` only for text that reads as coordinates, where
 * it is listed first.
 */
export function activeIdAfter(
  current: string | undefined,
  groups: readonly PaletteGroupView[],
): string | undefined {
  const rows = groups.flatMap((group) => group.rows);
  if (current !== undefined && rows.some((row) => row.id === current)) {
    return current;
  }
  let best: PaletteRow | undefined;
  for (const row of rows) {
    if (
      best === undefined ||
      TIERS.indexOf(row.tier) < TIERS.indexOf(best.tier)
    ) {
      best = row;
    }
  }
  if (best !== undefined && TIERS.indexOf(best.tier) <= TITLE_RANK) {
    return best.id;
  }
  return rows.find((row) => row.id === SEARCH_ROW_ID)?.id ?? best?.id;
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
