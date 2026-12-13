// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { isSitePath, isWebAddress } from "../ui/linkAddress";
import { MapCairnError } from "./MapCairnError";
import type { MapCairnOptions } from "./types";

function invalid(message: string): never {
  throw new MapCairnError("invalid-option", message);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertText(value: unknown, name: string): void {
  if (typeof value !== "string") {
    invalid(`${name} must be text.`);
  }
}

/** Text that something is named or said by, so an empty one is a nameless link or block. */
function assertNamed(value: unknown, name: string): void {
  assertText(value, name);
  if ((value as string).trim() === "") {
    invalid(`${name} cannot be empty.`);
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

/** What an address may be: a web address, or also a path on the page's own site. */
type AddressRule = "web" | "web-or-path";

/**
 * Throws unless `href` is an address a link may take. The part that draws the
 * link checks it again and leaves a bad one out, but a bad address is a page's
 * mistake, so it is said at mount.
 */
function assertAddress(href: unknown, name: string, rule: AddressRule): void {
  assertNamed(href, name);
  const text = href as string;
  const accepted =
    isWebAddress(text) || (rule === "web-or-path" && isSitePath(text));
  if (!accepted) {
    invalid(
      rule === "web"
        ? `${name} must be an http or https address, such as https://example.org.`
        : `${name} must be an http or https address, or a path on your site such as /about.`,
    );
  }
}

function assertLink(link: unknown, name: string, rule: AddressRule): void {
  assertObject(link, name);
  assertAddress(link.href, `${name}.href`, rule);
  assertNamed(link.label, `${name}.label`);
}

function assertLinks(links: unknown, name: string): void {
  if (!Array.isArray(links)) {
    invalid(`${name} must be an array of links.`);
  }
  links.forEach((entry, index) => {
    assertLink(entry, `${name}[${index}]`, "web-or-path");
  });
}

/**
 * Throws a `MapCairnError` naming the first thing wrong with the words and
 * links a page gave: the notes, the privacy address, the About block, the
 * credits link and the notice for a map that cannot run.
 */
export function assertHostText(options: MapCairnOptions): void {
  const { notes, privacyHref, about, creditsLink, engineNotice } = options;
  if (privacyHref !== undefined && privacyHref !== "") {
    assertAddress(privacyHref, "privacyHref", "web-or-path");
  }
  assertOptionalText(privacyHref, "privacyHref");
  if (notes !== undefined) {
    assertObject(notes, "notes");
    for (const name of ["privacy", "routing", "pinLookup"] as const) {
      assertOptionalText(notes[name], `notes.${name}`);
    }
  }
  if (about !== undefined) {
    assertObject(about, "about");
    assertNamed(about.heading, "about.heading");
    assertText(about.text, "about.text");
    assertLink(about.link, "about.link", "web");
    if (about.homeLink !== undefined) {
      assertLink(about.homeLink, "about.homeLink", "web-or-path");
    }
    if (about.links !== undefined) {
      assertLinks(about.links, "about.links");
    }
  }
  if (creditsLink !== undefined) {
    assertLink(creditsLink, "creditsLink", "web-or-path");
  }
  if (engineNotice !== undefined) {
    assertObject(engineNotice, "engineNotice");
    assertNamed(engineNotice.failed, "engineNotice.failed");
    assertNamed(engineNotice.stopped, "engineNotice.stopped");
    assertOptionalText(engineNotice.action, "engineNotice.action");
  }
}
