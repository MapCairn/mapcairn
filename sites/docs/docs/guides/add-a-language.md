---

title: Add a language
sidebar_label: Add a language
description: What a team supplies to add a language to the map, a checked starting template, and how to find the keys still missing.
---

# Add a language

English (British) is the only language the SDK and the reference site support, and no package ships another. The mechanism stays, so a team can add its own language, or a community can publish one, without forking a component. This page is the short path. [Translate the SDK](translate-the-sdk.md) has the detail on plurals, direction, fonts and offering a choice, and [Translate the interface](../tasks/translate-the-interface.md) builds a whole app around it.

## What a team supplies

- A tag and a name: the BCP 47 tag (`fr`) and the language's name in that language (`Français`), which the Language field shows.
- The text for every key the interface uses, with every `{placeholder}` the English text has, spelled the same, and the plural forms the language needs.
- The reading direction, when the tag does not imply it.
- Text for the host's own keys (`layer.` and `privacy.`) and for its definitions, if the host has them. A pack holds the SDK's text only.
- A font for a script IBM Plex Sans does not cover, and a person who speaks the language to review the words. The SDK has no machine translation.

## A checked starting template

`EN_GB_CATALOGUE` is the English text for every key, and `LanguagePack` is the shape of a language. This starts a pack with English in every value, so it already works and type-checks; replace the values one at a time:

```ts check
import {
  EN_GB_CATALOGUE,
  type LanguagePack,
  type MessageKey,
  type SdkMessageKey,
} from "@mapcairn/sdk";

/** Whether a key belongs to the reference host, not to the SDK's interface. */
function isHostKey(key: string): boolean {
  return key.startsWith("layer.") || key.startsWith("privacy.");
}

const messages = Object.fromEntries(
  (Object.keys(EN_GB_CATALOGUE) as MessageKey[])
    .filter((key) => !isHostKey(key))
    .map((key) => [key, EN_GB_CATALOGUE[key]]),
) as Record<SdkMessageKey, string>;

export const FRENCH: LanguagePack = {
  tag: "fr",
  label: "Français",
  messages,
};
```

Give the pack to `mountMap` or `<mapcairn-map>`, which take it as it is:

```ts no-check
import { mountMap } from "@mapcairn/sdk/browser";

mountMap(element, { languages: [FRENCH], language: "fr" });
```

A page with no build step can load the pack as a module. A host that builds its own `LanguageCatalogue` imports the pack inside the `load` it gives to `createLanguageCatalogue`, so the language downloads only when it is chosen (see [Offer more than one language](translate-the-sdk.md#offer-more-than-one-language)). A key added to the SDK in a later release needs a value in every pack, so run the check below again after you upgrade.

## Find the missing keys

`checkMessageCatalogue(language, catalogue, english)` compares a catalogue with English and returns a list of problems, each a `key` and a `problem`. `missing` is a key you have not written yet, and `copiedEnglish` is a value that is still the English text. Both are expected while a translation is in progress; the rest (`placeholders`, `pluralForms`, `unknown`, `emptyForm`) are mistakes.

```ts check
import { checkMessageCatalogue, EN_GB_CATALOGUE } from "@mapcairn/sdk";

const english = Object.fromEntries(
  Object.entries(EN_GB_CATALOGUE).filter(
    ([key]) => !key.startsWith("layer.") && !key.startsWith("privacy."),
  ),
);

/** The keys of a pack that are not written yet, or still read as English. */
export function unfinished(messages: Record<string, string>): string[] {
  return checkMessageCatalogue("fr", messages, english)
    .filter(
      ({ problem }) => problem === "missing" || problem === "copiedEnglish",
    )
    .map(({ key }) => key);
}
```

Run the check in your own tests with an empty list as the target, as [Check a catalogue](translate-the-sdk.md#check-a-catalogue) shows, once the language is done. To print what is left, copy `packages/web/scripts/catalogueCheck.mjs` from the repository: it prints how many keys a file is missing and how many match English, then lists each, and it reads a module that exports a `LanguagePack` as that pack's messages.

## Try it at the sizes that break

A translation is often longer than English. Before you ship, look at the map at 320 pixels wide and at 200 percent text, and, for a right-to-left language, with `dir="rtl"`. The repository's browser tests do this with sample languages (accented, expanded English and a small Arabic sample); see [Check the layout in sample languages](add-to-the-reference-site.md#check-the-layout-in-sample-languages).

## Where this is going

A message-format library such as Paraglide can sit behind the catalogue, so a team keeps its translations in that tool's files. A guide for it is proposed in [issue 1390](https://github.com/MapCairn/mapcairn/issues/1390); this page does not depend on it. A language pack from a community is outside the supported set, so the project does not review its words.
