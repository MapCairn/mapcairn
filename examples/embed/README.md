# `@mapcairn/example-embed`

A one-page Vite and React app that uses the SDK the way an outside app does: it imports `@mapcairn/core`, `@mapcairn/map` and `@mapcairn/theme` by package name and nothing else from this repository. It draws each map with the `<mapcairn-map>` element and gives it the services (`@mapcairn/core`'s fakes) as a property; the app's own code holds the page and the services. It runs on the SDK's fakes, so it requests nothing and loads no map engine. Its search runs over a few invented places held in memory. [Extending MapCairn](https://docs.mapcairn.org/guides/extending/) says what an app of your own provides.

It builds against the packages' `dist` (each script builds them first with `pnpm run build:sdk`) and needs no vanilla-extract plugin: `src/main.tsx` imports `@mapcairn/theme/tokens.css` and `@mapcairn/map/styles.css`, and `src/page.css` is a plain stylesheet whose rules (a box model, the page height, the grid that holds the two maps) change no primitive, so it needs no cascade layer (see the extending guide for an app whose base styles do).

```bash
pnpm --filter @mapcairn/example-embed run dev
pnpm --filter @mapcairn/example-embed run test
```

## Two themed maps

The page shows two maps, each inside a wrapper with its own class (`map-pine` and `map-heather`), with a different accent colour and typeface. `src/exampleThemes.ts` holds the two themes and calls `createThemeStylesheet` once for each, with the class as its scope, and joins the results into one stylesheet. `src/themeStylesheetPlugin.ts` serves that text as `example-themes.css`, in the dev server and in the build, and links it after the SDK's stylesheet. It is a file, never an inline `<style>`, so a policy with `style-src 'self'` allows it, and a theme below WCAG 2.2 AA fails the build with an error. The faces are families a device already has, so no font file is loaded. `src/exampleThemes.test.ts` fails if the stylesheet stops holding the rules of either scope. Light and dark stay one choice for the whole page: the SDK reads `data-theme` from the document element, so both maps follow it together. The page holds the one `main` landmark, so the elements do not draw their own (`main-landmark` is left off), and each element has a `label` (the theme's title) and a `region-id`, so the landmarks of the two maps have distinct names ("Map (Pine)" and "Map (Heather)"). `src/ExampleApp.test.tsx` checks that no two share a role and name.

## The element

`src/ExampleApp.tsx` defines the element once with `defineMapCairnElement()` before anything renders, because React 19 sets an object as a property only on an element that is already defined. Each map is a `<mapcairn-map>` with `label`, `region-id`, `tools` and the starting view as attributes, and the shared `services` and a `notes` object (the privacy note in Settings) as properties. React does not know the tag, so `src/mapElementJsx.ts` types it for this app. Both maps share one set of services, so the theme, the language and the selected features are one choice for the page; `services.selection` is the store of selected features, which a host reads with `getState()` and `subscribe(listener)`. In `0.3.0`, the element has `layersState`, a store of which layers are on, and `setLayerEnabled(id, enabled)`.

## Layers

The example's layers come from a runtime layer catalogue, built by `createExampleCatalogue` in `src/exampleServices.ts`.

| File                        | What it holds                                                                                                                                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/cairnsLayer.ts`        | One layer written by hand, as an outside app would write it, and the features the fake layer source returns for it.                                                                                                                                   |
| `src/serverMetadata.ts`     | The types of a made-up server's layer metadata: ids, titles, geometry types, field lists, renderers (unique values, class breaks, equal intervals), a feature or tile service and a credit.                                                           |
| `src/sampleServerLayers.ts` | That server's answer for four layers, a constant that nothing requests, and the features the fake source returns for two of them.                                                                                                                     |
| `src/mapServerLayers.ts`    | The sample mapper: server metadata to layer definitions. Read [Supply layers at runtime](https://docs.mapcairn.org/guides/extending/#supply-layers-at-runtime) for what it maps.                                                                      |
| `src/signedInRequests.ts`   | A request hook for a host behind a login: a bearer token for the host's own server and nothing for any other origin. Read [Serve a host that sits behind a login](https://docs.mapcairn.org/guides/extending/#serve-a-host-that-sits-behind-a-login). |

One of the four sample layers, `survey-notes`, has no text field to title a feature with, so the catalogue skips it and the example logs the reason to the console, one line with the path of each problem.

## Search

The example supplies a search provider and a suggestion provider of its own, so the search pill, its suggestions and the move to a result work with no service. They are written as a host would write them for a plain JSON place service, and they run against a local `fetch` that answers from memory.

| File                      | What it holds                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/placeSearch.ts`      | `PlaceSearchProvider` and `PlaceSuggestionProvider`: the request, the mapping of an item to a `SearchResult`, and the errors the ports allow. Also the local `fetch`. |
| `src/samplePlaces.ts`     | Five invented places, two with an extent. They name nothing real.                                                                                                     |
| `src/placeSearch.test.ts` | Runs the SDK's `runSearchProviderContract` and `runSuggestionProviderContract` against the providers, through `@mapcairn/core/contracts`.                             |

[Write a search provider](https://docs.mapcairn.org/guides/extending/#write-a-search-provider) explains each part and what to tell visitors. The element's pin card is the one that calls `reverse`, from Look up address; the example's tests do not open it, and the contract suite covers `reverse`. When a person picks a result, the map moves to it itself.

## Content Security Policy

`src/contentSecurityPolicy.ts` builds a strict Content-Security-Policy header from the basemaps and layers a host offers, reading each origin from the definitions with `@mapcairn/core`. The example page does not send it, because the example requests nothing. [Content Security Policy](https://docs.mapcairn.org/guides/content-security-policy/) says what it adds and what a host passes in itself.
