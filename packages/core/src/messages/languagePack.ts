// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "../ports/messages";

/**
 * The keys the SDK's own interface looks up: every `MessageKey`. A host's own
 * text (a site's data layers, its privacy page) is not in the union; it keeps
 * its own catalogue and reaches the SDK as a `HostText` or as plain text.
 * `lint/messageKeyUse.test.ts` keeps `MessageKey` to the keys an SDK package
 * looks up.
 */
export type SdkMessageKey = MessageKey;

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
