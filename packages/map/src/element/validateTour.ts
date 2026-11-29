// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { MountMapError } from "./MountMapError";
import type { MountTour } from "./types";

/** What a step can wait for, as `TourAdvance` of `@mapcairn/core` names them. */
const ADVANCE_KINDS = ["layer-on", "projection-changed", "surface"];

function invalid(message: string): never {
  throw new MountMapError("invalid-option", message);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertText(value: unknown, name: string): void {
  if (typeof value !== "string") {
    invalid(`${name} must be text.`);
  }
}

function assertCard(card: unknown, name: string): Record<string, unknown> {
  if (!isObject(card)) {
    invalid(`${name} must be an object.`);
  }
  assertText(card.heading, `${name}.heading`);
  assertText(card.text, `${name}.text`);
  return card;
}

function assertStep(step: unknown, at: number): void {
  const name = `tour.steps[${at}]`;
  const card = assertCard(step, name);
  assertText(card.id, `${name}.id`);
  const { advance } = card;
  if (!isObject(advance) || !ADVANCE_KINDS.includes(String(advance.kind))) {
    invalid(
      `${name}.advance must be an object whose kind is one of: ${ADVANCE_KINDS.join(", ")}.`,
    );
  }
}

/**
 * Throws a `MountMapError` naming the first thing wrong with a tour: its
 * version, its steps, or the words of its welcome card and ending.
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
  tour.steps.forEach(assertStep);
  const welcome = assertCard(tour.welcome, "tour.welcome");
  assertText(welcome.announcement, "tour.welcome.announcement");
  assertCard(tour.ending, "tour.ending");
}
