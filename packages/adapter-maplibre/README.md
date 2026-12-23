# `@mapcairn/adapter-maplibre`

[![npm version](https://img.shields.io/npm/v/@mapcairn/adapter-maplibre)](https://www.npmjs.com/package/@mapcairn/adapter-maplibre)
[![GitHub Release](https://img.shields.io/github/v/release/MapCairn/mapcairn)](https://github.com/MapCairn/mapcairn/releases)

The MapLibre GL JS adapter for MapCairn's `MapAdapter` port, and the styles that fit the engine into the map region. It is the one place in the SDK that imports a map engine: `@mapcairn/map` draws the interface and asks a `MapAdapter` for the map, and this package is the adapter that draws it with MapLibre. It builds on [`@mapcairn/core`](https://github.com/MapCairn/mapcairn/tree/main/packages/core) and [`@mapcairn/theme`](https://github.com/MapCairn/mapcairn/tree/main/packages/theme) only.

Most apps should install [`@mapcairn/sdk`](https://github.com/MapCairn/mapcairn/tree/main/packages/sdk) instead, which has this package already: it re-exports it at `@mapcairn/sdk/adapter-maplibre`, and its root stays free of the map engine. Install `@mapcairn/adapter-maplibre` on its own as the advanced option, for a host that wants fewer dependencies.

With `@mapcairn/core` it is also the whole route for a host that brings its own interface and uses no React: the adapter draws the map and the host does the rest. [Build a map without React](https://docs.mapcairn.org/guides/without-react/) has the steps and an example.

**Status:** pre-1.0. While the version starts with `0.`, a minor release (the middle number) can contain a breaking change to the public API and a patch release (the last number) is not meant to, so a caret range takes patch releases but not the next minor release. The [changelog](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md) names each breaking change the release finds, and [what counts as the public API](https://docs.mapcairn.org/guides/public-api/) says what is covered.

## Install

```bash
npm install @mapcairn/adapter-maplibre @mapcairn/core @mapcairn/theme maplibre-gl
pnpm add @mapcairn/adapter-maplibre @mapcairn/core @mapcairn/theme maplibre-gl
yarn add @mapcairn/adapter-maplibre @mapcairn/core @mapcairn/theme maplibre-gl
```

`@mapcairn/core` and `@mapcairn/theme` are peer dependencies at the adapter's own version, listed in the install line because Yarn does not install peers. `maplibre-gl` is a peer dependency too, so the app chooses the engine version (`^6.21.0`).

## Usage

Import the engine styles once, and give the adapter the URL of the engine's worker:

```ts
import "@mapcairn/adapter-maplibre/styles.css";
import { createMapLibreMapAdapter } from "@mapcairn/adapter-maplibre";

const createMap = () =>
  createMapLibreMapAdapter({
    loadWorkerUrl: async () => "/maplibre-gl-worker.mjs",
  });
```

A Vite app takes the URL from the bundler's own worker import, and another bundler must serve the file the same way. [Show a real map](https://docs.mapcairn.org/guides/extending/#show-a-real-map) has the steps, and the [Content Security Policy guide](https://docs.mapcairn.org/guides/content-security-policy/#worker-src) covers `worker-src`.

`createMap` is the adapter factory that goes in the `Services` bundle that you set as `services` on the `<mapcairn-map>` element of `@mapcairn/map`.

- `loadWorkerUrl` resolves to the URL of `maplibre-gl/dist/maplibre-gl-worker.mjs` as your app serves it. MapLibre 6 runs a module worker, and without this URL it looks for the file beside its own module, which inside a bundle names the wrong file, so the map never draws. It is a function so the adapter asks for the URL only when a map mounts, which lets a bundler load the worker lazily. A host that serves a hashed worker file with a long cache lifetime adds a key that names its Content Security Policy to the URL, so a changed policy reaches devices that already have the file.
- The adapter makes no request until a map mounts. The first mount loads the engine, its stylesheet and the worker, then the style and tiles of the basemap the app gave it, and nothing else. It has no default basemap and no origin of its own.
- `@mapcairn/adapter-maplibre/styles.css` hides the engine's own controls, sets its type and background from the design tokens and lets the engine's cursors inherit the map's. Every rule starts from an internal attribute that the `<mapcairn-map>` element puts on its map region (not public API, so do not select on it), so it only styles a map that the element hosts. Import it once, beside the tokens and the styles of `@mapcairn/map`.
- `createMapLibreMapAdapter` returns a `MapAdapter`, the port between the interface and an engine. Passing it to the element is public; the port's members are `@beta` and can change in a `1.x` release, so calling one, or writing an adapter of your own, is outside the promise. [The public API guide](https://docs.mapcairn.org/guides/public-api/) says what that means.

The package is ESM only: it has no `main` field and no CommonJS build. A TypeScript project needs `moduleResolution` set to `node16`, `nodenext` or `bundler`; `node10` is not supported. That holds for every 1.x release ([supported versions](https://docs.mapcairn.org/guides/supported-versions/)).

The five MapCairn packages share one version, and this package takes `@mapcairn/core` and `@mapcairn/theme` as exact peers, so you list them yourself and keep every `@mapcairn/*` package you list at one version. If you list `@mapcairn/core` at another version, the npm install fails with `ERESOLVE`, and pnpm shares one copy and warns. With two copies, which a package manager that ignores peers can leave you with, errors from one copy fail an `instanceof` check against the other (`MapEngineError`, `LayerError`, `SearchError`), and the `Fake*` classes of the two copies do not mix. `npm ls @mapcairn/core` shows one version when all is well.

## Exports

| Export                                  | What it is                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| `createMapLibreMapAdapter(options)`     | Builds a `MapAdapter` over MapLibre GL JS                                       |
| `MapLibreMapAdapterOptions`             | The options type: `loadWorkerUrl`, a function that resolves to the worker's URL |
| `@mapcairn/adapter-maplibre/styles.css` | The compiled engine styles                                                      |

`TILE_LAYER_SLOW_MS`, how long a tile layer may load before it is reported slow, is also exported and is `@internal`: the project's own tests step a clock past it, and it can change in any release. The adapter class, the engine loader and the options only tests use are not exported, so they can change. The built declarations do not import `maplibre-gl`, so a project that type-checks without the engine installed still works.

## Licence

`@mapcairn/adapter-maplibre` is licensed under Apache-2.0, an open-source licence that allows commercial use, and the [licence text](https://github.com/MapCairn/mapcairn/blob/main/packages/adapter-maplibre/LICENSE) comes with the package. If you redistribute the SDK, with or without changes, include a copy of the licence and the NOTICE file, keep its copyright, patent and attribution notices, and say which files you changed. You do not have to publish the source of an app you build with it. [What the licence means for your project](https://docs.mapcairn.org/guides/licence/) says it in plain words and is not legal advice. The SDK packages depend only on permissively licensed packages, and `maplibre-gl` is BSD-3-Clause. The [licence section of the repository README](https://github.com/MapCairn/mapcairn#licence) says more.

## Contributing and changes

The source and the issue tracker are in the [repository](https://github.com/MapCairn/mapcairn); file a bug in the [issue tracker](https://github.com/MapCairn/mapcairn/issues). Ask a question in [Discussions](https://github.com/MapCairn/mapcairn/discussions). Report a security problem privately, as [`SECURITY.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/SECURITY.md) explains, not in an issue. Read [`CONTRIBUTING.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/CONTRIBUTING.md) before you send a pull request. Changes between releases are listed in [`CHANGELOG.md`](https://github.com/MapCairn/mapcairn/blob/main/CHANGELOG.md).
