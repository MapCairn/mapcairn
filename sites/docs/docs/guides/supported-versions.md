---

title: Supported versions
sidebar_label: Supported versions
description: The browsers, Node, MapLibre and package managers the SDK supports, what is promised for every 1.x release, which of them a test covers, and which releases get security fixes.
---

# Supported versions

One page for what the SDK is built and tested against, and for what stays true across 1.x releases. A version outside the tables may work, but nothing here proves it.

## What an app needs

| Part             | Supported                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| MapLibre GL JS   | `maplibre-gl` `^6.21.0`, a required peer of `@mapcairn/sdk` and `@mapcairn/adapter-maplibre`                               |
| Module format    | ESM only, with no CommonJS build                                                                                           |
| TypeScript       | A `moduleResolution` of `bundler`, `node16` or `nodenext`; `node10` is not supported                                       |
| Bundler          | Vite, with plain Vite and no vanilla-extract plugin; any bundler that handles a CSS import should work, none else is tried |
| Package managers | npm, pnpm (strict peers), Yarn and Bun; the consumer check installs the packed packages with each of them                  |

The SDK packages declare no Node range (`engines`), so an install never fails on the Node version. The consumer check runs on Node 24, the oldest supported line, and a server-rendered host renders on whichever Node it runs. [The promise for 1.x](#the-promise-for-1x) says which Node lines are supported.

## What the repository needs

Working on MapCairn itself needs Node `>=24` and pnpm `>=12.25.1`, the `engines` in the root `package.json`. An app that only installs the SDK needs neither.

## Browsers

The browser tests of the reference site run in these projects:

- Chromium on desktop, and on a Pixel 7 profile for a phone.
- WebKit on an iPhone 15 profile, for the specs that cover the map's start-up, the basemap, the keyboard, the sheet and the app shell.
- Firefox on desktop, for the same specs as WebKit, in the same CI shards as the other projects (headed under a virtual display, because headless Firefox in the CI image has no WebGL).
- A right-to-left layout, and the test languages (expanded English, mirrored English and a small Arabic sample), in Chromium.

Firefox is not a supported target; its project is there to catch differences between engines. The consumer check draws the README's quickstart in Chromium only, and draws the browser route's example page in Firefox only where Firefox is installed.

## The promise for 1.x

This is what an app can rely on across every 1.x release. It promises only what a required check runs; the rest is best effort, which is expected to work and carries no promise, so nothing in it can be a breaking change. Before 1.0.0 none of it is promised: a minor release may change any of it, as [the public API](public-api.md) says.

**Node.** An app needs Node only to build with a bundler or to render the element on a server; in the browser the SDK needs none.

- Promised: Node 26 and Node 24. Node 26 is the line in `.node-version`: the required `build` and `e2e` checks and the hosted sites' builds use it. Node 24 is the oldest line the root `engines` allows (`>=24`): the required `SDK packages` check installs, builds and renders the packed packages on it, for every pull request that changes the packages, their dependencies or the release scripts, and CI also runs the unit tests on it.
- Best effort: later even-numbered LTS lines are expected to work. A line becomes promised once a required check runs it.
- A promised Node line is dropped only after Node itself has ended its life, in a minor release, and the release notes of the minor before it say so. An app on a line Node no longer maintains already gets no security fixes from Node, so this is not a breaking change.
- The SDK packages declare no `engines`: the packages run in the browser, so a field would make a strict installer refuse an install for a Node the SDK never runs on. `engines` is a rule for working on the repository.

**Browsers.** The promise is the latest major version of what the browser tests run.

- Promised: Chromium-based browsers (Chrome, and Edge through Chromium) and Safari or WebKit (macOS, and every browser on iOS), at the latest major version, as Playwright ships them in the browser tests.
- Best effort: an earlier major version of those browsers, and Firefox. Firefox is expected to work. Its project runs a subset of the specs, locally and in CI, and the promise does not include it.
- A browser needs WebGL, which the map engine requires; one without it is not supported.
- What the browser route's `blob:` worker needs from an older Safari is in [Content Security Policy](content-security-policy.md), and is best effort.

**Frameworks, Blazor and .NET.** The element is a standard custom element, so it is expected to work in any framework and in Blazor. Promised: the template declarations type-check against React 19, Preact 11, Solid 2, Vue 3, Svelte 5, Astro 7 and Qwik 1 (`examples/typings`), in the `typecheck` step of the required `build` check. Best effort: rendering the element in a framework's own build, which no check runs apart from the React example's build, and Blazor on .NET, whose example no workflow builds (see [Use the map from Blazor](blazor.md)).

**Fixes.** The latest 1.x minor release gets security fixes as a patch release. An older 1.x minor release gets no fixes. Support for 1.x after 2.0.0 will be decided and announced with 2.0.0. A patch is published for all five packages together under one version, because each requires the exact version of the others, so no package has a patch release of its own. A fix is announced as a GitHub security advisory and a deprecation of the affected versions on npm, which is the maintainer's step. [SECURITY.md](https://github.com/MapCairn/mapcairn/blob/main/.github/SECURITY.md) is the policy.

**Module format.** Every 1.x release is ESM only, with no CommonJS build and no `main` field. Adding a CommonJS build would not break an app, but removing the ES modules would, so the format does not change before 2.0.0.

**The MapLibre peer range.** The adapter works with the MapLibre versions its range names, so the rule is about what an app must run, not about the SDK's exports.

- Dropping support for a MapLibre major version is a major release.
- Widening the range to accept a newer MapLibre major version is a minor release, once the adapter's tests pass against it.
- Raising the lower bound within the same MapLibre major version is a minor release, when a later engine release fixes something the adapter works around or adds something the SDK needs. It changes no exported name. The release notes of the minor before announce it, and the new bound is never a version the MapLibre project no longer supports. Without this, a workaround for an old engine's behavior could only be removed with a major release.

## What is tested at the edges

- **No React.** The release's consumer check installs the umbrella alone, builds the README's quickstart with plain Vite and draws it in Chromium, and a test fails when an SDK package lists React in its manifest or imports it in its source.
- **The stated range and the manifests.** A test fails when the MapLibre range on this page differs from the peer ranges of the SDK packages, or when the Node and pnpm ranges differ from the root `engines`.
- **The MapLibre floor.** The `MapLibre floor` workflow installs the lowest `maplibre-gl` the adapter's peer range allows, read from its manifest, in place of the newer release the lockfile pins, checks that the adapter resolves it, type-checks the adapter against it and runs the adapter's tests. Those tests mock the engine, so the check proves the adapter builds against the floor's types and its own logic holds, not how the real engine behaves. It does not run the consumer check. It is a required check, so a pull request that breaks the floor does not merge.
- **Package managers.** The consumer check installs and renders with npm (also with `--legacy-peer-deps`), strict pnpm, Yarn and Bun.

See the [README](https://github.com/MapCairn/mapcairn/blob/main/README.md) for the install line and [Embed a map](./embed-a-map.md) for a whole app.
