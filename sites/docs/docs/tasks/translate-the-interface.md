---

title: Translate the interface
sidebar_label: Translate the interface
description: Change the words the interface shows, or offer a choice of languages, without forking a component.
---

# Translate the interface

Put the interface from [Get started](../get-started.md) in your own words, with the search box and the other controls translated, and offer two languages with a way to switch between them.

The code uses [`createMessageCatalogue`](../api/core/createMessageCatalogue.md), [`EN_GB_CATALOGUE`](../api/core/EN_GB_CATALOGUE.md) and the element's `languages` property. This page describes the element, which is in `0.3.0`.

## How the words are held

Every piece of text the interface shows is a key in a message catalogue: `tools.search.places` is "Search places". British English is the source language and ships with the SDK as `EN_GB_CATALOGUE`. A translation is a plain object that holds some or all of the keys. A key it leaves out falls back to the English value, so a half-finished translation still works. The SDK supplies the mechanism and you supply the words; it ships no machine translation.

## Change the words

`createMessageCatalogue(language, catalogue, fallback)` builds the catalogue the services use. This one changes the search box's placeholder to French and leaves every other word English. Create `src/french.ts` with it. It has its own `createMap`, and keeps the search box from Get started:

```ts check
/// <reference types="vite/client" />
import {
  createFakeServices,
  createMessageCatalogue,
  defineMapCairnElement,
  EN_GB_CATALOGUE,
  type MapCairnMapElement,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

const FRENCH = { "tools.search.places": "Rechercher un lieu" };

const createMapAdapter = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => {
      const worker = await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      );
      return worker.default;
    },
  });

export function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "11");
  map.setAttribute("tools", "search");
  map.services = createFakeServices({
    messages: createMessageCatalogue("fr", FRENCH, EN_GB_CATALOGUE),
    createMapAdapter,
  });
  return map;
}
```

Now change `src/main.ts`. Delete `createMapAdapter` and `createMap`, and the imports only they used. Add this import. The rest of the file stays as it is in Get started:

```ts no-check
import { createMap } from "./french";
```

The first argument is the catalogue's language, a BCP 47 tag. It sets how numbers, lists and plurals are formatted, and the reading direction when it is a right-to-left language. The element puts that tag in the `lang` attribute of its own element, and the direction in `dir` unless you set `dir` on the element yourself. A string may hold `{name}` placeholders, which a translation must keep, and plural forms such as `one{{count} item} other{{count} items}`.

## Offer more than one language

A page that offers a choice gives the element `languages`, a list of the languages besides English. Each has a `tag`, a `label` (the language's name in that language), the `messages` by key and, if it needs one, a `direction`. English is always offered and is the fallback, so leave it out of the list, and a key a language leaves out reads in English. Replace `src/french.ts` with this; `main.ts` needs no further change. The `settings` tool is where people switch language, and the `language` attribute sets the language the map starts in:

```ts check
/// <reference types="vite/client" />
import {
  createFakeServices,
  defineMapCairnElement,
  type MapCairnMapElement,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter } from "@mapcairn/sdk/adapter-maplibre";

const createMapAdapter = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => {
      const worker = await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      );
      return worker.default;
    },
  });

export function createMap(): MapCairnMapElement {
  defineMapCairnElement();
  const map = document.createElement("mapcairn-map") as MapCairnMapElement;
  map.setAttribute("latitude", "-33.92");
  map.setAttribute("longitude", "18.42");
  map.setAttribute("zoom", "11");
  map.setAttribute("tools", "search settings");
  map.services = createFakeServices({ createMapAdapter });
  map.languages = [
    {
      tag: "fr",
      label: "Français",
      messages: { "tools.search.places": "Rechercher un lieu" },
    },
  ];
  return map;
}
```

The person's choice is saved as the language setting, a tag or "Automatic", which follows the browser. With Automatic the map picks the first of the browser's languages that you offer, by exact tag and then by language subtag, so `fr-CA` gets `fr`, and otherwise English. The Settings panel shows a language control, with each language under its own name, when more than one is offered. A `language` attribute is written to the settings every time the map is drawn or drawn again, and when it changes, so it replaces what a person chose; leave it out to let the settings decide. Give the list once: with `languages` and a catalogue in `services.languages` the element draws no map and sends a `mapcairn-error` that says which to remove.

## One language for the page and the map

A page that makes a message store with [`createMessageStore`](../api/core/createMessageStore.md), for its own text, tab title and page language, can give it to the element as the `messageStore` property. The map then reads the language from that store and makes none of its own, so the page and the map are in one language. The page keeps the store given its services; the map never does. Without `messageStore` the map makes its own.

## Your own words in the map

The words the map cannot know, such as your privacy note, an About block in Help, a link after the credits, the notice for a map that cannot start and the first-visit tour, are plain data on the element: the properties `notes`, `privacyHref`, `about`, `creditsLink`, `engineNotice` and `tour`. The `tour` is deprecated and removed in a later release. Each text is a message key, which reads in the map's language, or text as written. A text as written has no `lang` of its own, so give it in the language the map speaks.

## Direction, fonts and the page itself

- Set `<html lang>` and `<html dir>` yourself, and keep them in step with the language in use. The SDK's layout uses logical properties, so it mirrors in a right-to-left language, and `languageDirection` reads the direction from a tag.
- The SDK ships IBM Plex Sans only. A script it does not cover, such as Arabic or Thai, needs a font you load.
- Mark text in another language, such as a provider's own name, with `lang` on its element.

## Check your catalogue

`checkMessageCatalogue(language, catalogue, EN_GB_CATALOGUE, options)` compares a catalogue with the English one and returns each problem as a key and a kind, such as a key that is missing or unknown, a blank form, placeholders that differ from English, plural forms that differ, or a value copied from English. Run it in your own tests. [Translate the SDK](../guides/translate-the-sdk.md) has the full guide: the list of keys, plurals, the pseudo-locales, layer and basemap text, and right-to-left checks.

## When it goes wrong

- **A key your translation leaves out.** The English value is shown. This is how a partial translation works. A key that this version of the SDK has no message for is ignored, with one warning in the console.
- **A language that fails to load.** A language you give as `languages` is plain data and loads at once. A catalogue you give as `services.languages` loads on demand: if its `load` rejects, the previous language stays on screen, the Settings panel says so with a Try again button, and `load` is called again the next time the setting or the browser's languages change.
- **A tag nobody offers.** A `language` attribute that is not offered is a `mapcairn-error` that lists the tags on offer. A person's choice or the browser's languages that nobody offers fall back to English.
- **A list built wrong.** A `languages` entry with no tag, a tag used twice, or `en-GB` is a `mapcairn-error` that names the fix.

## Related

- [Translate the SDK](../guides/translate-the-sdk.md) has the full guide: the keys, plurals, layer text and right-to-left checks.
- [Troubleshooting](../troubleshooting.md) explains the catalogue errors and warnings.
- [Host the map on a server-rendered page](host-on-a-server-rendered-page.md) covers setting `lang` and `dir` on the server.
