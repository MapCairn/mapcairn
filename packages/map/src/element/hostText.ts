// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type MessageCatalogue, resolveText } from "@mapcairn/core";
import type { HelpAbout } from "../panels/HelpSection/helpAbout";
import type { MapCairnLink, MapCairnOptions } from "./types";

/** The words and links a page gave, as the options hold them. */
export type HostContent = Pick<
  MapCairnOptions,
  "notes" | "privacyHref" | "about" | "creditsLink" | "engineNotice"
>;

/** What the notice for a map that cannot run says, in the active language. */
export interface ResolvedEngineNotice {
  readonly failed: string;
  readonly stopped: string;
  readonly action: string | undefined;
}

/** The page's words in the active language, ready for the parts that show them. */
export interface HostText {
  /** The privacy statement: `null` for none, which leaves out the statement. */
  readonly privacyNote: string | null;
  /** Where the privacy policy is: an empty string for no link. */
  readonly privacyHref: string;
  readonly routingNote: string | undefined;
  readonly pinLookupNote: string | undefined;
  readonly about: HelpAbout | undefined;
  readonly creditsLink: { href: string; label: string } | undefined;
  readonly engineNotice: ResolvedEngineNotice | undefined;
}

function optional(
  messages: MessageCatalogue,
  text: string | undefined,
): string | undefined {
  return text === undefined ? undefined : resolveText(messages, text);
}

function link(messages: MessageCatalogue, source: MapCairnLink) {
  return { href: source.href, label: resolveText(messages, source.label) };
}

function aboutFor(
  messages: MessageCatalogue,
  about: HostContent["about"],
): HelpAbout | undefined {
  if (about === undefined) {
    return undefined;
  }
  return {
    heading: resolveText(messages, about.heading),
    text: resolveText(messages, about.text),
    link: link(messages, about.link),
    ...(about.homeLink === undefined
      ? {}
      : { homeLink: link(messages, about.homeLink) }),
    ...(about.links === undefined
      ? {}
      : { links: about.links.map((source) => link(messages, source)) }),
  };
}

function engineNoticeFor(
  messages: MessageCatalogue,
  notice: HostContent["engineNotice"],
): ResolvedEngineNotice | undefined {
  if (notice === undefined) {
    return undefined;
  }
  return {
    failed: resolveText(messages, notice.failed),
    stopped: resolveText(messages, notice.stopped),
    // A blank name is no button, as an empty one is.
    action:
      notice.action?.trim() === ""
        ? undefined
        : optional(messages, notice.action),
  };
}

/**
 * Resolves what the page gave in the map's active language: a message key
 * reads in it and any other text is as written. Nothing the page left out is
 * filled in, so a note that is left out keeps the interface's own default.
 */
export function hostTextOf(
  messages: MessageCatalogue,
  content: HostContent,
): HostText {
  const { notes } = content;
  return {
    privacyNote: optional(messages, notes?.privacy) ?? null,
    privacyHref: content.privacyHref ?? "",
    routingNote: optional(messages, notes?.routing),
    pinLookupNote: optional(messages, notes?.pinLookup),
    about: aboutFor(messages, content.about),
    creditsLink:
      content.creditsLink === undefined
        ? undefined
        : link(messages, content.creditsLink),
    engineNotice: engineNoticeFor(messages, content.engineNotice),
  };
}
