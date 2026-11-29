// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FOCUS_TARGETS,
  SHEET_SECTIONS,
  SURFACE_KINDS,
  TOUR_ADVANCE_KINDS,
  TOUR_SIDES,
} from "@mapcairn/core";
import { MountMapError } from "./MountMapError";
import type { MountTour } from "./types";

function invalid(message: string): never {
  throw new MountMapError("invalid-option", message);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Text that a card, a step or an announcement is said by, so an empty one says nothing. */
function assertNamed(value: unknown, name: string): void {
  if (typeof value !== "string") {
    invalid(`${name} must be text.`);
  }
  if (value.trim() === "") {
    invalid(`${name} cannot be empty.`);
  }
}

/** Throws unless `value` is one of `allowed`, naming them. */
function assertOneOf(
  value: unknown,
  allowed: readonly string[],
  name: string,
): void {
  if (typeof value !== "string" || !allowed.includes(value)) {
    invalid(`${name} must be one of: ${allowed.join(", ")}.`);
  }
}

function assertCard(card: unknown, name: string): Record<string, unknown> {
  if (!isObject(card)) {
    invalid(`${name} must be an object.`);
  }
  assertNamed(card.heading, `${name}.heading`);
  assertNamed(card.text, `${name}.text`);
  return card;
}

function assertAdvance(advance: unknown, name: string): void {
  if (!isObject(advance)) {
    invalid(`${name} must be an object.`);
  }
  assertOneOf(advance.kind, TOUR_ADVANCE_KINDS, `${name}.kind`);
  if (advance.kind === "surface") {
    assertOneOf(advance.surface, SURFACE_KINDS, `${name}.surface`);
  }
}

function assertStep(step: unknown, at: number, seen: Set<string>): void {
  const name = `tour.steps[${at}]`;
  const card = assertCard(step, name);
  assertNamed(card.id, `${name}.id`);
  if (seen.has(card.id as string)) {
    invalid(`${name}.id is a duplicate: "${card.id}" names another step too.`);
  }
  seen.add(card.id as string);
  assertAdvance(card.advance, `${name}.advance`);
  if (card.target !== undefined) {
    assertOneOf(card.target, FOCUS_TARGETS, `${name}.target`);
  }
  if (card.side !== undefined) {
    assertOneOf(card.side, TOUR_SIDES, `${name}.side`);
  }
  if (card.opens !== undefined) {
    assertOneOf(card.opens, SHEET_SECTIONS, `${name}.opens`);
  }
}

/**
 * Throws a `MountMapError` naming the first thing wrong with a tour: its
 * version, its steps (each one's words, id, how it ends, target, side and
 * section, and no id twice), or the words of its welcome card and ending.
 */
export function assertTour(tour: MountTour | undefined): void {
  if (tour === undefined) {
    return;
  }
  if (!isObject(tour)) {
    invalid("tour must be an object.");
  }
  if (!Number.isInteger(tour.version) || tour.version < 1) {
    invalid("tour.version must be a whole number from 1.");
  }
  if (!Array.isArray(tour.steps) || tour.steps.length === 0) {
    invalid("tour.steps must be a list with at least one step.");
  }
  const seen = new Set<string>();
  tour.steps.forEach((step, at) => {
    assertStep(step, at, seen);
  });
  const welcome = assertCard(tour.welcome, "tour.welcome");
  assertNamed(welcome.announcement, "tour.welcome.announcement");
  assertCard(tour.ending, "tour.ending");
}
