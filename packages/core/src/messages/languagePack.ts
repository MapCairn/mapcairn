// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "../ports/messages";

/** The prefixes of the keys only the reference host shows: the data layers' wording and the privacy page. */
export const HOST_MESSAGE_KEY_PREFIXES = ["layer.", "privacy."] as const;

/**
 * The keys of text only the reference host shows: those under
 * {@link HOST_MESSAGE_KEY_PREFIXES}. They are in {@link MessageKey} so one
 * catalogue holds everything, and a language pack leaves them out: the host
 * translates them beside the pack.
 */
export type HostMessageKey = Extract<
  MessageKey,
  `${(typeof HOST_MESSAGE_KEY_PREFIXES)[number]}${string}`
>;

/**
 * Whether a message key is a {@link HostMessageKey}.
 *
 * @param key - A message key, or any text.
 */
export function isHostMessageKey(key: string): key is HostMessageKey {
  return HOST_MESSAGE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** The keys the SDK's own interface uses: every {@link MessageKey} that is not a {@link HostMessageKey}. */
export type SdkMessageKey = Exclude<MessageKey, HostMessageKey>;

/**
 * One language the SDK ships: data only, with no code, so a bundler keeps just
 * the packs a page imports and a page with no build can load one as a module.
 * It has the same shape as the `languages` entries of `mountMap` and
 * `<mapcairn-map>`, so a pack is passed to them as it is.
 */
export interface LanguagePack {
  /** A BCP 47 language tag, such as `"af"`. */
  readonly tag: string;
  /** The language's name in that language, which the language switcher shows. */
  readonly label: string;
  /** The reading direction, when it is not the one the tag implies. */
  readonly direction?: "ltr" | "rtl";
  /** The text for every {@link SdkMessageKey}, so a missing key fails the type check. */
  readonly messages: Readonly<Record<SdkMessageKey, string>>;
}
