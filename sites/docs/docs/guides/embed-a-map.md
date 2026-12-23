---

title: Embed a map
sidebar_label: Embed a map
description: What each part of the Get started app does, what a strict Content Security Policy needs, and how another bundler serves the worker file.
---

# Embed a map

What each part of the app from [Get started](../get-started.md) is for, and what to change to make it your own. The files are on that page and are not repeated here.

## What each part does

- `defineMapCairnElement()` registers the `<mapcairn-map>` element. Importing the SDK registers nothing, so the page decides when. It does nothing on a server.
- `createBrowserServices({ createMapAdapter })`, from `@mapcairn/sdk/browser-services`, gives the services a browser can fill, with the map adapter passed in: the device's position, the clipboard, saving and opening files, the system theme, the device's preferences, the page address, settings kept between visits and the source that fetches feed layers. Pass any member of `Services` beside the adapter to use yours instead. It brings no search, suggestions or routing: pass a provider to offer them. It keeps settings and the last view the person moved to in `localStorage` under keys that start with `mapcairn:`, which your privacy text may need to say, and writes the view, the basemap, the layers and shared shapes to the address after the `#`, so an app whose router uses the `#`, or that keeps nothing on the device, passes its own `url` or `settings`. A page with more than one map gives every map but one a `url` of its own (`new MemoryUrlState()`), because they would all write the one address. Where the app builds the services is the composition root. The element needs the whole of `Services`, as a plain object, and draws nothing until `map.services` is set.
- `createMapLibreMapAdapter` draws the map with MapLibre GL JS. An adapter is the code that fills one port, an interface the SDK defines for something outside it. This one needs the address of the engine's worker file, which a Vite app gets from the `?worker&url` import.
- The attributes `latitude`, `longitude` and `zoom` set the starting view, and `tools` lists the tools to add: any of `search`, `layers`, `directions`, `draw`, `locate`, `settings` and `commands`, separated by spaces. `draw` also measures, and `commands` adds the Commands button, in the search pill when `search` is also in `tools` (and in the bar when it is not, or where the map is too narrow for the pill to keep its placeholder), and its keyboard shortcut, which open the command palette. The shortcut is Command + K on macOS, iOS and iPadOS and Ctrl + K elsewhere. It works while focus is inside the map, and on a map with `main-landmark`, which is the whole page, also from the page itself, though never from a field outside the map. It is on only when `commands` is in `tools`: leave the tool out to turn the button and the shortcut off, and the page's own Ctrl + K or Command + K is left alone. Zoom, the compass, the credits and the scale are always there. `directions` needs `services.routing` and is left out, with a warning, without it.
- The element lays out everything over the map itself: the search box at the top, the bar of labeled buttons, the buttons at the end, the sheet that opens for Layers and Settings, and the credits.
- The element has no `main` landmark by default, because a page has one. If your page has none, add the `main-landmark` attribute, and give each of several maps its own `label`.
- `basemap`, `theme`, `label`, `language` and `tools` are also properties that reflect to these attributes, so `map.tools = ["search", "draw"]` and `map.setAttribute("tools", "search draw")` do the same (`tools` reads as an array and is set from an array or the attribute's text), and `undefined` removes the attribute. Every field of `MapCairnOptions` is an element property except `requestInit`, which only `mountMap` takes. Reading `basemap`, `theme`, `language` or `tools` returns what the page set, not what a person chose in Layers or Settings, unlike `view`.
- The basemap follows the theme: with no `basemap` attribute the element draws the built-in catalog's Bright in the light theme and Fiord in the dark theme, so the map and its placeholder color agree in both. To show one basemap in every theme, set the `basemap` attribute to its id; an id the catalog does not hold is a `mapcairn-error`. Both default basemaps are served by a public tile provider (OpenFreeMap), so choose the basemap whose terms and privacy you accept.

## Types for Vite

The first line of `main.ts`, `/// <reference types="vite/client" />`, gives TypeScript the types of the `?worker&url` import and of a plain CSS import. The `vanilla-ts` template already gives TypeScript the `vite/client` types, so the line only matters when your project does not. Without the types, `tsc --noEmit` reports TS2307 for the worker import and TS2882 for `import "./page.css"` when `noUncheckedSideEffectImports` is on.

## Listen to the map

The element sends events that bubble, each a `CustomEvent` with what happened in `detail`: `mapcairn-view-change` (the view the map stopped on), `mapcairn-click`, `mapcairn-feature-click` and `mapcairn-error`, `mapcairn-ready` (no `detail`: sent once for each map, when its `ready` resolves, so again for each map the element draws after a redraw or after it was removed and added again later; a map whose first start failed sends none), and, when you give an `engineNotice` with a button, `mapcairn-notice-action`. A mistake in what you gave the element, such as a tool name that is not one, is a `mapcairn-error` with a `MapCairnError` that says what to change.

```ts check
import type { MapCairnMapElement } from "@mapcairn/sdk";

export function logView(map: MapCairnMapElement): void {
  map.addEventListener("mapcairn-view-change", (event) => {
    console.log(event.detail.zoom);
  });
  map.addEventListener("mapcairn-error", (event) => {
    console.warn(event.detail.message);
  });
}
```

Once the map has drawn, `map.map` is its handle, with `setView`, `update`, `chooseBasemap`, `showMeasurement`, `closeMeasurement` (tagged `@beta`: it closes Draw and drops a shape that was not finished), `showResult`, `setLayerEnabled`, `refreshLayer`, `setOverlay`, `clearOverlay`, `registerCommands` and `openCommandPalette`. It is `undefined` before the map draws and after it is removed.

Three more members are tagged `@beta`, on the handle and the element. `refreshLayer(id)` loads one layer again, for a page that changed its data: a feed or query layer asks its source for fresh data, and a tile layer has its tiles requested again (see [Serving layers to MapCairn](serving-layers.md)). `setOverlay(id, { geometries })` draws GeoJSON lines and polygons of your own, for example a shape the person edited that you have not saved yet, and `clearOverlay(id)` removes that one overlay. An overlay is not a layer: it is not in `layersState`, the shared link, the credits or the shapes a person draws, it takes no tap, and it goes when you clear it or the map is destroyed. The map draws it in its own look (a data palette color with a dashed outline), so you choose none, and it stays through a basemap change and a switch between flat and globe. A shape that is not a line or polygon, a position out of range or more than the import limits (500 shapes, 10 000 positions) is a `MapCairnError` of kind `invalid-option`, and a `mapcairn-error` on the element.

## Typed use in a framework

`<mapcairn-map>` is a standard custom element, so it works wherever HTML and JavaScript run, with or without these types. They only make a framework's template checker accept the tag and check what you give it. The element's own types are `MapCairnMapElement` and `MapCairnMapEventMap`, and `MapCairnMapProps` is the attributes and properties a template can set, all from `@mapcairn/sdk`. A page on the browser route takes `MapCairnMapElement` and `MapCairnMapEventMap` from `@mapcairn/sdk/browser` in the declarations below instead, and writes `MapCairnMapProps<MapCairnMapElement>` wherever one says `MapCairnMapProps`; CI compiles the React declaration that way. Plain TypeScript, DOM and Lit code need one declaration, because neither `@mapcairn/sdk` nor `@mapcairn/sdk/browser` adds `mapcairn-map` to `HTMLElementTagNameMap` (two declarations of one tag with different types do not compile together, and a custom tag name needs its own anyway). Declare it for the element type and tag name your page uses, and `document.querySelector("mapcairn-map")` is typed:

```ts no-check
import type { MapCairnMapElement } from "@mapcairn/sdk/browser";

declare global {
  interface HTMLElementTagNameMap {
    "mapcairn-map": MapCairnMapElement;
  }
}
```

For a page that registers the element from `@mapcairn/sdk` or `@mapcairn/map`, import `MapCairnMapElement` from there instead.

For a framework with a JSX or template type that can be extended, save the declaration for yours as a `.d.ts` file in your project. CI type-checks each one against React 19, Preact 11, Solid 2, Vue 3, Svelte 5, Astro 7 and Qwik 1, and checks that a misspelled property, a wrong value for `theme`, `zoom`, `services` and `about`, and a misspelled field of an event's `detail` are refused. TypeScript does not check a hyphenated JSX attribute that a declaration lacks, so in React, Preact, Solid and Qwik a misspelled event name or `region-id` is not refused; Vue and Svelte refuse a misspelled event name. It compiles TypeScript files that use the types, not the frameworks' own template compilers or language servers, so a `.vue`, `.svelte` or `.astro` file is checked by your editor's tooling against the same types. A `.d.ts` file that augments a framework's module needs that framework installed, which a project that uses it has.

React. Events are `on` and the event's name, and React 19 sets the properties on the element once it is defined, so load the element before the first render.

```ts no-check whole source="examples/typings/react/mapcairn-map.d.ts"
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { DetailedHTMLProps, HTMLAttributes } from "react";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": DetailedHTMLProps<
        Omit<HTMLAttributes<MapCairnMapElement>, keyof MapCairnMapProps>,
        MapCairnMapElement
      > &
        MapCairnMapProps &
        MapCairnMapHandlers;
    }
  }
}
```

Preact. The same, from Preact's own attribute types.

```ts no-check whole source="examples/typings/preact/mapcairn-map.d.ts"
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "preact";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "preact" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        HTMLAttributes<MapCairnMapElement>,
        keyof MapCairnMapProps
      > &
        MapCairnMapProps &
        MapCairnMapHandlers;
    }
  }
}
```

Solid. A plain attribute is written as an attribute, so the element's properties take `prop:` (`prop:services={services}`, which Solid's runtime source handles) and the events take `on:`, which is assumed from Solid's naming and not confirmed for Solid 2. CI checks the types, not that Solid delivers an event under that name.

```ts no-check whole source="examples/typings/solid/mapcairn-map.d.ts"
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapPropertyName,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { JSX as SolidJSX } from "@solidjs/web";

/** Solid writes a plain attribute as an attribute, so the element's properties take `prop:`. */
type MapCairnMapSolidProps = {
  [Name in keyof MapCairnMapProps as Name extends MapCairnMapPropertyName
    ? `prop:${Name}`
    : Name]: MapCairnMapProps[Name];
};

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on:${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        SolidJSX.HTMLAttributes<MapCairnMapElement>,
        keyof MapCairnMapProps
      > &
        MapCairnMapSolidProps &
        MapCairnMapHandlers;
    }
  }
}
```

Vue. Vue sets a property on a custom element that has it, so `:services="services"` works; tell the compiler the tag is a custom element with `isCustomElement` so it is not looked up as a component.

```ts no-check whole source="examples/typings/vue/mapcairn-map.d.ts"
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "vue";

declare module "vue" {
  interface GlobalComponents {
    "mapcairn-map": new () => {
      $props: Omit<HTMLAttributes, keyof MapCairnMapProps> & MapCairnMapProps;
      $emit: <Name extends keyof MapCairnMapEventMap>(
        event: Name,
        payload: MapCairnMapEventMap[Name],
      ) => void;
      $el: MapCairnMapElement;
    };
  }
}
```

Svelte. Properties are set on the element when it has them. The event forms, `on:mapcairn-click` and `onmapcairn-click`, are assumed from Svelte's event naming and not confirmed for a name with a hyphen; CI checks the types, not that Svelte delivers an event under either.

```ts no-check whole source="examples/typings/svelte/mapcairn-map.d.ts"
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "svelte/elements";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on:${Name}` | `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare global {
  namespace svelteHTML {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        HTMLAttributes<MapCairnMapElement>,
        keyof MapCairnMapProps
      > &
        MapCairnMapProps &
        MapCairnMapHandlers;
    }
  }
}
```

Astro. A `.astro` template renders to HTML, so only attributes reach the element. Set the properties from a client script, where `document.querySelector("mapcairn-map")` is typed once the declaration above is in your project.

```ts no-check whole source="examples/typings/astro/mapcairn-map.d.ts"
import type { MapCairnMapPropertyName, MapCairnMapProps } from "@mapcairn/sdk";

/**
 * An `.astro` template renders to HTML, so only attributes reach the element:
 * the properties (`services`, `layers`, `about` and the rest) are set from a
 * client script, and events are listened for there too.
 */
type MapCairnMapAttributes = Omit<MapCairnMapProps, MapCairnMapPropertyName>;

declare global {
  namespace astroHTML.JSX {
    interface IntrinsicElements {
      "mapcairn-map": astroHTML.JSX.HTMLAttributes & MapCairnMapAttributes;
    }
  }
}
```

Qwik. Qwik serializes what a component renders, so only attributes reach the element: set the properties from a `ref`. The event form `on-mapcairn-click$` is assumed from Qwik's `on<event>$` naming and not confirmed for an event name with a hyphen; CI checks the types, not that Qwik delivers an event under that name.

```ts no-check whole source="examples/typings/qwik/mapcairn-map.d.ts"
import type { QwikIntrinsicElements } from "@builder.io/qwik";
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapPropertyName,
  MapCairnMapProps,
} from "@mapcairn/sdk";

/**
 * Qwik serializes what a component renders, so only attributes reach the
 * element: set the properties (`services`, `layers`, `about` and the rest) from
 * a `ref` once the element is defined.
 */
type MapCairnMapAttributes = Omit<MapCairnMapProps, MapCairnMapPropertyName>;

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on-${Name}$`]?: (
    event: MapCairnMapEventMap[Name],
    element: MapCairnMapElement,
  ) => void;
};

declare module "@builder.io/qwik" {
  namespace QwikJSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        QwikIntrinsicElements["div"],
        keyof MapCairnMapAttributes
      > &
        MapCairnMapAttributes &
        MapCairnMapHandlers;
    }
  }
}
```

Angular has no type declaration to add. Add `CUSTOM_ELEMENTS_SCHEMA` to the component's `schemas`, and Angular accepts the tag and any binding on it, so `[services]="services"` sets the property and `(mapcairn-click)="onClick($event)"` listens. That turns off Angular's checking of the tag, so a misspelled binding is not an error and `$event` is not typed; for a typed handler, take the element with `viewChild<ElementRef<MapCairnMapElement>>("map")` and call `addEventListener` on it. CI has no Angular check.

## Another bundler

Serve `maplibre-gl/dist/maplibre-gl-worker.mjs` as a same-origin file and resolve `loadWorkerUrl` to its address. The adapter makes no request until a map draws, and then asks only for what the basemap names.

## Under a strict Content Security Policy

The Get started app needs only the default basemaps' origin, `https://tiles.openfreemap.org`, in `connect-src` and `img-src`, with the worker served from the page's own origin. A line to start from:

```text
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tiles.openfreemap.org; font-src 'self'; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:
```

[Content Security Policy](content-security-policy.md) says what each directive is for, including when `worker-src` needs `blob:`.

## Next

- [Build a map without React](without-react.md) uses only `@mapcairn/core`, `@mapcairn/theme` and the MapLibre adapter, with an interface of your own.
- [Use the map from Blazor](blazor.md) draws the element from a Blazor Web App on .NET 10, in each render mode, from files served as static files.
- [Extending MapCairn](extending.md) lists what an app provides around the SDK and how to add a basemap, a data layer, a search or routing provider, or an adapter of your own.
- [`examples/embed`](https://github.com/MapCairn/mapcairn/blob/main/examples/embed/README.md) is a larger app on the fakes: two themed maps drawn with the `<mapcairn-map>` element, with layers and a search provider of its own.
