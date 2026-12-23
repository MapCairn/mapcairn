// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DefinitionText } from "../ports/messages";

/**
 * A heading the command palette lists commands under. Two commands that name
 * a group with the same `id` are in one group.
 */
export interface MapCommandGroup {
  /** What identifies the group; commands that share it share the group. */
  readonly id: string;
  /** The heading: a message key, a plain string or a host-keyed text. */
  readonly title: DefinitionText;
  /** Where the group sits among the others: lower comes first. */
  readonly order: number;
}

/**
 * One thing a person can ask the command palette to do. A command is data:
 * nothing switches on its `id`.
 */
export interface MapCommand {
  /** A stable id, unique among the commands a map offers. */
  readonly id: string;
  /** What the row says. */
  readonly title: DefinitionText;
  /** Extra words that find the command, written in the language in use. */
  readonly keywords?: readonly DefinitionText[];
  /** The group the command is listed in. */
  readonly group: MapCommandGroup;
  /** A short state shown with the row, such as "On", "Off" or "Current". */
  readonly detail?: DefinitionText;
  /** Does the work. A rejected promise or a throw is reported as a failure. */
  readonly run: () => void | Promise<void>;
  /**
   * Whether the command exists at all. Returning false leaves it out of the
   * palette, for a control the page did not opt in to or that is not there.
   */
  readonly enabledWhen?: () => boolean;
  /**
   * The reason the command cannot run for now. Returning text keeps the row
   * but disables it and shows the text as its description.
   */
  readonly unavailableReason?: () => DefinitionText | undefined;
}

/**
 * Lists the commands one part of a page offers. It is a function because the
 * list changes as layers load and basemaps differ by map; the palette reads
 * it each time it opens and just before it runs a command.
 */
export type MapCommandSource = () => readonly MapCommand[];
