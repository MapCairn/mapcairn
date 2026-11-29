// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { MountMapError } from "./MountMapError";
import type { MapCairnOptions } from "./types";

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

function assertOptionalText(value: unknown, name: string): void {
  if (value !== undefined) {
    assertText(value, name);
  }
}

function assertObject(
  value: unknown,
  name: string,
): asserts value is Record<string, unknown> {
  if (!isObject(value)) {
    invalid(`${name} must be an object.`);
  }
}

function assertLink(link: unknown, name: string): void {
  assertObject(link, name);
  assertText(link.href, `${name}.href`);
  assertText(link.label, `${name}.label`);
}

/**
 * Throws a `MountMapError` naming the first thing wrong with the words and
 * links a page gave: the notes, the privacy address, the About block, the
 * credits link and the notice for a map that cannot run.
 */
export function assertHostText(options: MapCairnOptions): void {
  const { notes, privacyHref, about, creditsLink, engineNotice } = options;
  assertOptionalText(privacyHref, "privacyHref");
  if (notes !== undefined) {
    assertObject(notes, "notes");
    for (const name of ["privacy", "routing", "pinLookup"] as const) {
      assertOptionalText(notes[name], `notes.${name}`);
    }
  }
  if (about !== undefined) {
    assertObject(about, "about");
    assertText(about.heading, "about.heading");
    assertText(about.text, "about.text");
    assertLink(about.link, "about.link");
    if (about.homeLink !== undefined) {
      assertLink(about.homeLink, "about.homeLink");
    }
  }
  if (creditsLink !== undefined) {
    assertLink(creditsLink, "creditsLink");
  }
  if (engineNotice !== undefined) {
    assertObject(engineNotice, "engineNotice");
    assertText(engineNotice.failed, "engineNotice.failed");
    assertText(engineNotice.stopped, "engineNotice.stopped");
    assertOptionalText(engineNotice.action, "engineNotice.action");
  }
}
