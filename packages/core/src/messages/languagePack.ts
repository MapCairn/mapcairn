// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "../ports/messages";

/**
 * The keys of text only the reference host shows: those under the prefixes
 * `layer.` (the data layers' wording) and `privacy.` (the privacy page). They
 * are in `MessageKey` so one catalogue holds everything, and a language
 * pack leaves them out: the host translates them beside the pack. The prefixes
 * are listed once more, as data, in `lint/hostKeys.ts`, which a test keeps in
 * step with this type.
 */
export type HostMessageKey = Extract<
  MessageKey,
  `layer.${string}` | `privacy.${string}`
>;

/** The keys the SDK's own interface uses: every `MessageKey` that is not a `HostMessageKey`. */
export type SdkMessageKey = Exclude<MessageKey, HostMessageKey>;

/**
 * One language a host or a community package supplies: data only, with no code,
 * so a page with no build can load it as a module. The SDK ships none but
 * English. It has the same shape as the `languages` entries of `mountMap` and
 * `<mapcairn-map>`, so a pack is passed to them as it is.
 */
export interface LanguagePack {
  /** A BCP 47 language tag, such as `"fr"`. */
  readonly tag: string;
  /** The language's name in that language, which the language switcher shows. */
  readonly label: string;
  /** The reading direction, when it is not the one the tag implies. */
  readonly direction?: "ltr" | "rtl";
  /** The text for every `SdkMessageKey`, so a missing key fails the type check. */
  readonly messages: Readonly<Record<SdkMessageKey, string>>;
}
